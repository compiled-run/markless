import { walk, type Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { isFunctionExpressionNode, unwrapTypeAssertion } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import type {
	SemanticGraphBinding,
	SemanticGraphDependency,
	SemanticStorageLookup,
} from '../../artifacts.ts';
import { evaluateConstantExpression, type ConstantValue } from './constant-values.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import { deriveQueryExpression } from './roster-position.ts';
import { styleDeclarationText, type StyleTextPiece } from './style-object.ts';
import type { WalkState } from './types.ts';

// A computed's value for every value of the one saved value it reads, from syntax that only compares it with fixed strings.

const NOT_CONSTANT: ConstantValue = { ok: false };
// Stands for every value no case names: unequal to each fixed string, and a key no fixed object owns.
const OTHER = Object.freeze({ other: true });

type Subject = { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };

/** What a computed's value is worked out from: its body, or the CSS text of a `style={{ ... }}` object in order. */
export type ComputedBody = Node | ReadonlyArray<StyleTextPiece>;

const isStyleText = (body: ComputedBody): body is ReadonlyArray<StyleTextPiece> => Array.isArray(body);
const styleValues = (pieces: ReadonlyArray<StyleTextPiece>) =>
	pieces.filter((piece) => typeof piece !== 'string');

/** A computed's body, held from when it was collected until its lookup is worked out. */
export function rememberComputedBody(
	state: WalkState,
	binding: SemanticGraphBinding,
	body: ComputedBody,
	// The reads of the value itself, without an enclosing arm's test; the binding's own once finalized otherwise.
	dependencies?: ReadonlyArray<SemanticGraphDependency>,
): void {
	state.computedBodies.set(bodyKey(binding), { body, ...(dependencies && { dependencies }) });
}

const bodyKey = (binding: SemanticGraphBinding) =>
	`${binding.componentId ?? ''}|${binding.sharedDefinitionId ?? ''}|${binding.id}`;

/** Puts `storageLookup` on every computed whose value is a table over the one value it reads. */
export function collectStorageLookups(state: WalkState): void {
	const bindings = state.graph.graphBindings;
	const byId = new Map<string, SemanticGraphBinding>();
	for (const binding of bindings) if (binding.kind === 'computed') byId.set(binding.id, binding);
	const done = new Map<SemanticGraphBinding, SemanticStorageLookup | null>();
	const visit = (
		binding: SemanticGraphBinding,
		visiting: Set<SemanticGraphBinding>,
	): SemanticStorageLookup | null => {
		if (done.has(binding)) return done.get(binding)!;
		if (visiting.has(binding)) return null;
		visiting.add(binding);
		const remembered = state.computedBodies.get(bodyKey(binding));
		const lookup: SemanticStorageLookup | null = remembered
			? storageLookupOf(
					remembered.body,
					remembered.dependencies ?? binding.dependencies ?? [],
					state,
					(graphNodeId): SemanticStorageLookup | null => {
						const other = byId.get(graphNodeId);
						return other ? visit(other, visiting) : null;
					},
				)
			: null;
		done.set(binding, lookup);
		return lookup;
	};
	for (let index = 0; index < bindings.length; index++) {
		const binding = bindings[index]!;
		if (binding.kind !== 'computed' || binding.async) continue;
		const lookup = visit(binding, new Set());
		if (lookup) bindings[index] = { ...binding, storageLookup: lookup };
	}
}

function storageLookupOf(
	body: ComputedBody,
	dependencies: ReadonlyArray<SemanticGraphDependency>,
	state: WalkState,
	lookupOf: (graphNodeId: string) => SemanticStorageLookup | null,
): SemanticStorageLookup | null {
	const expression = isStyleText(body) ? body : returnedExpression(body);
	const written = isStyleText(body) ? styleValues(body)[0]?.value : body;
	const shown = written ? expressionSource(written, state.source) : '';
	const at = `${state.filename}:${lineColumn(state.source, written?.start)}`;
	const refuse = (reason: 'reshapes' | 'other-reads' | 'call') =>
		subject ? { kind: 'refused' as const, subject, reason, source: shown, at } : null;
	const names = new Map<string, Subject | { readonly lookup: SemanticStorageLookup }>();
	let subject: Subject | undefined;
	let readsOther = false;
	for (const dependency of dependencies) {
		if (
			dependency.local.members.length > 0 &&
			dependency.path.length !== dependency.local.members.length
		) {
			readsOther = true;
			continue;
		}
		const lookup = lookupOf(dependency.graphNodeId);
		const own: Subject | undefined =
			lookup?.kind === 'lookup' || lookup?.kind === 'value'
				? lookup.subject
				: lookup?.kind === 'refused' || dependency.graphNodeId.startsWith('computed:')
					? undefined
					: { graphNodeId: dependency.graphNodeId, path: dependency.path };
		if (lookup?.kind === 'refused') {
			subject ??= lookup.subject;
			readsOther = true;
			continue;
		}
		if (!own) {
			readsOther = true;
			continue;
		}
		if (subject && !sameSubject(subject, own)) readsOther = true;
		subject ??= own;
		names.set(dependencySource(dependency), lookup?.kind === 'lookup' ? { lookup } : own);
	}
	// Only a saved value, or a prop a caller may pass one through, is unknown until the page opens.
	if (!subject || !SAVED_OR_PASSED.test(subject.graphNodeId)) return null;
	if (readsOther) return refuse('other-reads');
	if (!expression) return refuse('reshapes');
	const values = isStyleText(expression) ? styleValues(expression) : null;
	const roots = isStyleText(expression) ? values!.map(({ value }) => value) : [expression];
	if (roots.some(declaresNames)) return refuse('reshapes');
	const isSubject = (node: Node) => {
		const reference = unwrapTypeAssertion(node);
		const named = reference.type === 'Identifier' ? names.get(reference.name) : undefined;
		return !!named && !('lookup' in named);
	};
	if (!isStyleText(expression)) {
		if (isSubject(expression)) return { kind: 'value', subject };
	} else if (values!.length === 1 && isSubject(roots[0]!)) {
		const at = expression.indexOf(values![0]!);
		const before = expression.slice(0, at).join('');
		const after = expression.slice(at + 1).join('');
		return {
			kind: 'value',
			subject,
			format: {
				before: `${before}${values![0]!.cssName}:`,
				after: `;${after}`,
				empty: before + after,
			},
		};
	}

	const literals = new Set<string>();
	let misuse: 'reshapes' | 'call' | null = null;
	for (const root of roots)
		walk(root, {
			enter(node, path) {
				if (!isSubject(node)) return;
				const { parent, key } = path;
				if (is.oneOf(parent, ['MemberExpression', 'Property']) && !parent.computed && (key === 'property' || key === 'key'))
					return;
				path.skip();
				const comparedTo =
					parent?.type === 'BinaryExpression' && EQUALITY.has(parent.operator)
						? fixedString(key === 'left' ? parent.right : parent.left)
						: undefined;
				if (comparedTo !== undefined) literals.add(comparedTo);
				else if (parent?.type === 'MemberExpression' && key === 'property')
					for (const own of fixedKeys(parent.object, state)) literals.add(own);
				else misuse ??= parent?.type === 'CallExpression' ? 'call' : 'reshapes';
			},
		});
	if (misuse) return refuse(misuse);
	for (const named of names.values())
		if ('lookup' in named && named.lookup.kind === 'lookup')
			for (const [value] of named.lookup.cases) literals.add(value);

	const results: Array<readonly [string | typeof OTHER, unknown]> = [];
	for (const value of [...literals, OTHER]) {
		const evaluate = (node: Node) =>
			evaluateConstantExpression(
				node,
				(identifier) => {
					const named = names.get(identifier.name);
					if (!named) return NOT_CONSTANT;
					if (!('lookup' in named)) return { ok: true, value };
					if (named.lookup.kind !== 'lookup') return NOT_CONSTANT;
					const hit = named.lookup.cases.find(([candidate]) => candidate === value);
					return { ok: true, value: hit ? hit[1] : named.lookup.otherwise };
				},
				(inner, evaluateInner) => evaluateOperator(inner, evaluateInner, state),
			);
		const evaluated = isStyleText(expression)
			? evaluateStyleText(expression, evaluate)
			: evaluate(expression);
		if (!evaluated.ok || !isPlainData(evaluated.value)) return refuse('reshapes');
		results.push([value, evaluated.value]);
	}
	const otherwise = results.at(-1)![1];
	return {
		kind: 'lookup',
		subject,
		cases: results.slice(0, -1).map(([value, result]) => [value as string, result] as const),
		otherwise,
	};
}

const SAVED_OR_PASSED = /^(storage|prop):/;
const EQUALITY = new Set(['===', '!==', '==', '!=']);

function evaluateStyleText(
	pieces: ReadonlyArray<StyleTextPiece>,
	evaluate: (node: Node) => ConstantValue,
): ConstantValue {
	let text = '';
	for (const piece of pieces) {
		if (typeof piece === 'string') {
			text += piece;
			continue;
		}
		const value = evaluate(piece.value);
		if (!value.ok || !isPrimitive(value.value)) return NOT_CONSTANT;
		text += styleDeclarationText(piece.cssName, piece.bare, value.value);
	}
	return { ok: true, value: text };
}

function evaluateOperator(
	node: Node,
	evaluate: (node: Node) => ConstantValue,
	state: WalkState,
): ConstantValue | undefined {
	switch (node.type) {
		case 'BinaryExpression': {
			const left = evaluate(node.left);
			const right = evaluate(node.right);
			if (!left.ok || !right.ok) return NOT_CONSTANT;
			const [a, b] = [left.value, right.value];
			switch (node.operator) {
				case '===':
				case '!==':
				case '==':
				case '!=': {
					if (!isPrimitiveOrOther(a) || !isPrimitiveOrOther(b)) return NOT_CONSTANT;
					const equal = node.operator.length === 3 ? a === b : looselyEqual(a, b);
					return { ok: true, value: node.operator.startsWith('!') ? !equal : equal };
				}
				case '+':
					return (typeof a === 'string' || typeof a === 'number') &&
						(typeof b === 'string' || typeof b === 'number')
						? { ok: true, value: (a as string) + (b as string) }
						: NOT_CONSTANT;
				default:
					return NOT_CONSTANT;
			}
		}
		case 'LogicalExpression': {
			const left = evaluate(node.left);
			if (!left.ok || left.value === OTHER) return NOT_CONSTANT;
			const takesRight =
				node.operator === '&&'
					? !!left.value
					: node.operator === '||'
						? !left.value
						: left.value == null;
			return takesRight ? evaluate(node.right) : left;
		}
		case 'ConditionalExpression': {
			const test = evaluate(node.test);
			if (!test.ok || test.value === OTHER) return NOT_CONSTANT;
			return evaluate(test.value ? node.consequent : node.alternate);
		}
		case 'UnaryExpression': {
			if (node.operator !== '!') return undefined;
			const argument = evaluate(node.argument);
			return argument.ok && argument.value !== OTHER
				? { ok: true, value: !argument.value }
				: NOT_CONSTANT;
		}
		case 'TemplateLiteral': {
			let text = '';
			for (const [index, quasi] of node.quasis.entries()) {
				text += quasi.value.cooked ?? '';
				const expression = node.expressions[index];
				if (!expression) continue;
				const part = evaluate(expression);
				if (!part.ok || !isPrimitive(part.value)) return NOT_CONSTANT;
				text += String(part.value);
			}
			return { ok: true, value: text };
		}
		case 'CallExpression': {
			const callee = unwrapTypeAssertion(node.callee);
			const convert = callee.type === 'Identifier' ? CONVERSIONS.get(callee.name) : undefined;
			const [converted, ...others] = node.arguments;
			if (!convert || !converted || others.length > 0 || node.optional) return NOT_CONSTANT;
			if (resolvedSymbolAt(state.semantic(), callee.start) !== null) return NOT_CONSTANT;
			const argument = evaluate(converted);
			if (!argument.ok || !isPrimitive(argument.value)) return NOT_CONSTANT;
			return { ok: true, value: convert(argument.value) };
		}
		case 'MemberExpression': {
			if (!node.computed) return undefined;
			const key = evaluate(node.property);
			if (!key.ok || key.value !== OTHER) return undefined;
			const holder = evaluate(node.object);
			return holder.ok && isPlainObject(holder.value)
				? { ok: true, value: undefined }
				: NOT_CONSTANT;
		}
		default:
			return undefined;
	}
}

// The conversions a saved string can go through and still be a table; GLOBAL_CONVERSION_FUNCTIONS names more.
const CONVERSIONS = new Map<string, (value: unknown) => unknown>([
	['String', String],
	['Boolean', Boolean],
	['Number', Number],
]);

function looselyEqual(a: unknown, b: unknown): boolean {
	if (a === OTHER || b === OTHER) return a === b;
	// eslint-disable-next-line eqeqeq
	return a == b;
}

function returnedExpression(body: Node): Node | null {
	const derive: Node = unwrapTypeAssertion(body);
	if (!isFunctionExpressionNode(derive)) return derive;
	return derive.generator ? null : deriveQueryExpression(derive);
}

const DECLARING = [
	'ArrowFunctionExpression',
	'FunctionExpression',
	'VariableDeclaration',
	'AssignmentExpression',
	'UpdateExpression',
] as const satisfies readonly Node['type'][];

// A name the body declares could shadow the value it reads; such a body is left to run.
function declaresNames(root: Node): boolean {
	let declares = false;
	walk(root, {
		enter(node, path) {
			if (!is.oneOf(node, DECLARING)) return;
			declares = true;
			path.stop();
		},
	});
	return declares;
}

function dependencySource(dependency: SemanticGraphDependency): string {
	return dependency.local.name;
}

function sameSubject(a: Subject, b: Subject): boolean {
	return a.graphNodeId === b.graphNodeId && a.path.join('.') === b.path.join('.');
}

function fixedString(node: Node): string | undefined {
	const current: Node = unwrapTypeAssertion(node);
	if (is.StringLiteral(current)) return current.value;
	return current.type === 'TemplateLiteral' && current.expressions.length === 0
		? (current.quasis[0]?.value.cooked ?? '')
		: undefined;
}

function fixedKeys(node: Node,state: WalkState): ReadonlyArray<string> {
	const value = evaluateConstantExpression(
		node,
		() => NOT_CONSTANT,
		(inner, evaluate) => evaluateOperator(inner, evaluate, state),
	);
	return value.ok && isPlainObject(value.value) ? Object.keys(value.value) : [];
}

function isPrimitive(value: unknown): boolean {
	return (
		value === null ||
		value === undefined ||
		['string', 'number', 'boolean'].includes(typeof value)
	);
}

function isPrimitiveOrOther(value: unknown): boolean {
	return value === OTHER || isPrimitive(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value) && value !== OTHER;
}

function isPlainData(value: unknown): boolean {
	if (value === OTHER) return false;
	if (isPrimitive(value)) return typeof value !== 'number' || Number.isFinite(value);
	if (Array.isArray(value)) return value.every(isPlainData);
	return isPlainObject(value) && Object.values(value).every(isPlainData);
}

function lineColumn(source: string, offset: number | undefined): string {
	if (offset === undefined) return '';
	let line = 1;
	let column = 1;
	for (let index = 0; index < offset && index < source.length; index++) {
		if (source.charCodeAt(index) === 10) {
			line++;
			column = 1;
		} else column++;
	}
	return `${line}:${column}`;
}
