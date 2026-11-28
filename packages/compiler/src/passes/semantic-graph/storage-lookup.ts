import {
	asNodes,
	getIdentifierName,
	isNode,
	unwrapTypeAssertion,
	type AnyNode,
} from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import type {
	SemanticGraphBinding,
	SemanticGraphDependency,
	SemanticStorageLookup,
} from '../../artifacts.ts';
import { evaluateConstantExpression, type ConstantValue } from './constant-values.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import { styleDeclarationText, type StyleTextPiece } from './style-object.ts';
import type { WalkState } from './types.ts';

// A computed's value for every value of the one saved value it reads, from syntax that only compares it with fixed strings.

const NOT_CONSTANT: ConstantValue = { ok: false };
// Stands for every value no case names: unequal to each fixed string, and a key no fixed object owns.
const OTHER = Object.freeze({ other: true });

type Subject = { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };

const STYLE_TEXT = 'MarklessStyleText';

/** A `style={{ ... }}` object's CSS text as a tree the lookup reads, built from its lowering. */
export function styleTextTree(pieces: ReadonlyArray<StyleTextPiece>): AnyNode {
	const first = pieces.find((piece) => typeof piece !== 'string') as
		| { readonly value: AnyNode }
		| undefined;
	return { type: STYLE_TEXT, pieces, start: first?.value.start, end: first?.value.end };
}

/** A computed's body, held from when it was collected until its lookup is worked out. */
export function rememberComputedBody(
	state: WalkState,
	binding: SemanticGraphBinding,
	body: AnyNode,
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
	rawBody: AnyNode,
	dependencies: ReadonlyArray<SemanticGraphDependency>,
	state: WalkState,
	lookupOf: (graphNodeId: string) => SemanticStorageLookup | null,
): SemanticStorageLookup | null {
	const expression = returnedExpression(rawBody);
	const shown = expressionSource(rawBody, state.source);
	const at = `${state.filename}:${lineColumn(state.source, rawBody.start as number | undefined)}`;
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
	if (!expression || declaresNames(expression)) return refuse('reshapes');
	const passesThrough = (node: AnyNode | undefined) => {
		const name = referenceName(node);
		const named = name === undefined ? undefined : names.get(name);
		return !!named && !('lookup' in named);
	};
	if (passesThrough(expression)) return { kind: 'value', subject };
	const pieces =
		expression.type === STYLE_TEXT
			? (expression.pieces as ReadonlyArray<StyleTextPiece>)
			: undefined;
	const values = pieces?.flatMap((piece) => (typeof piece === 'string' ? [] : [piece]));
	if (pieces && values!.length === 1 && passesThrough(values![0]!.value)) {
		const at = pieces.indexOf(values![0]!);
		const before = pieces.slice(0, at).join('');
		const after = pieces.slice(at + 1).join('');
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
	const isSubject = (node: AnyNode | undefined) => {
		const name = referenceName(node);
		const named = name === undefined ? undefined : names.get(name);
		return !!named && !('lookup' in named);
	};
	const visit = (node: AnyNode, parent: AnyNode | undefined, key: string): void => {
		const namesKey =
			(parent?.type === 'MemberExpression' && key === 'property' && !parent.computed) ||
			(parent?.type === 'Property' && key === 'key' && !parent.computed);
		if (isSubject(node) && !namesKey) {
			const comparedTo =
				parent?.type === 'BinaryExpression' && EQUALITY.has(parent.operator as string)
					? fixedString(
							key === 'left' ? (parent.right as AnyNode) : (parent.left as AnyNode),
						)
					: undefined;
			if (comparedTo !== undefined) literals.add(comparedTo);
			else if (parent?.type === 'MemberExpression' && parent.computed && key === 'property')
				for (const own of fixedKeys(parent.object as AnyNode, state)) literals.add(own);
			else misuse ??= parent?.type === 'CallExpression' ? 'call' : 'reshapes';
			return;
		}
		for (const [childKey, child] of Object.entries(node)) {
			if (childKey === 'loc' || childKey === 'range' || childKey === 'parent') continue;
			if (Array.isArray(child)) {
				for (const item of child) if (isNode(item)) visit(item, node, childKey);
			} else if (isNode(child)) visit(child, node, childKey);
		}
	};
	for (const root of values?.map((piece) => piece.value) ?? [expression])
		visit(root, undefined, '');
	if (misuse) return refuse(misuse);
	for (const named of names.values())
		if ('lookup' in named && named.lookup.kind === 'lookup')
			for (const [value] of named.lookup.cases) literals.add(value);

	const results: Array<readonly [string | typeof OTHER, unknown]> = [];
	for (const value of [...literals, OTHER]) {
		const evaluated = evaluateConstantExpression(
			expression,
			(identifier) => {
				const named = names.get(getIdentifierName(identifier) ?? '');
				if (!named) return NOT_CONSTANT;
				if (!('lookup' in named)) return { ok: true, value };
				if (named.lookup.kind !== 'lookup') return NOT_CONSTANT;
				const hit = named.lookup.cases.find(([candidate]) => candidate === value);
				return { ok: true, value: hit ? hit[1] : named.lookup.otherwise };
			},
			(node, evaluate) => evaluateOperator(node, evaluate, state),
		);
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

function evaluateOperator(
	node: AnyNode,
	evaluate: (node: AnyNode | undefined) => ConstantValue,
	state: WalkState,
): ConstantValue | undefined {
	switch (node.type) {
		case 'BinaryExpression': {
			const left = evaluate(node.left as AnyNode);
			const right = evaluate(node.right as AnyNode);
			if (!left.ok || !right.ok) return NOT_CONSTANT;
			const [a, b] = [left.value, right.value];
			switch (node.operator) {
				case '===':
				case '!==':
				case '==':
				case '!=': {
					if (!isPrimitiveOrOther(a) || !isPrimitiveOrOther(b)) return NOT_CONSTANT;
					const equal = (node.operator as string).length === 3 ? a === b : looselyEqual(a, b);
					return { ok: true, value: (node.operator as string).startsWith('!') ? !equal : equal };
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
			const left = evaluate(node.left as AnyNode);
			if (!left.ok || left.value === OTHER) return NOT_CONSTANT;
			const takesRight =
				node.operator === '&&'
					? !!left.value
					: node.operator === '||'
						? !left.value
						: left.value == null;
			return takesRight ? evaluate(node.right as AnyNode) : left;
		}
		case 'ConditionalExpression': {
			const test = evaluate(node.test as AnyNode);
			if (!test.ok || test.value === OTHER) return NOT_CONSTANT;
			return evaluate((test.value ? node.consequent : node.alternate) as AnyNode);
		}
		case 'UnaryExpression': {
			if (node.operator !== '!') return undefined;
			const argument = evaluate(node.argument as AnyNode);
			return argument.ok && argument.value !== OTHER
				? { ok: true, value: !argument.value }
				: NOT_CONSTANT;
		}
		case 'TemplateLiteral': {
			const quasis = asNodes(node.quasis);
			let text = '';
			const expressions = asNodes(node.expressions);
			for (let index = 0; index < quasis.length; index++) {
				text += String((quasis[index]!.value as { cooked?: string }).cooked ?? '');
				if (index >= expressions.length) continue;
				const part = evaluate(expressions[index]);
				if (!part.ok || !isPrimitive(part.value)) return NOT_CONSTANT;
				text += String(part.value);
			}
			return { ok: true, value: text };
		}
		case 'CallExpression': {
			const callee = unwrapTypeAssertion(node.callee as AnyNode | undefined);
			const name = callee?.type === 'Identifier' ? getIdentifierName(callee) : null;
			const args = asNodes(node.arguments);
			if (!name || !CONVERSIONS.has(name) || args.length !== 1 || node.optional)
				return NOT_CONSTANT;
			if (resolvedSymbolAt(state.semantic(), callee!.start as number) !== null)
				return NOT_CONSTANT;
			const argument = evaluate(args[0]);
			if (!argument.ok || !isPrimitive(argument.value)) return NOT_CONSTANT;
			return { ok: true, value: CONVERSIONS.get(name)!(argument.value) };
		}
		case STYLE_TEXT: {
			let text = '';
			for (const piece of node.pieces as ReadonlyArray<StyleTextPiece>) {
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
		case 'MemberExpression': {
			if (!node.computed) return undefined;
			const key = evaluate(node.property as AnyNode);
			if (!key.ok || key.value !== OTHER) return undefined;
			const holder = evaluate(node.object as AnyNode);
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

function returnedExpression(node: AnyNode): AnyNode | undefined {
	const body = unwrapTypeAssertion(node);
	if (body?.type !== 'ArrowFunctionExpression' && body?.type !== 'FunctionExpression')
		return body;
	if (asNodes(body.params).length > 0 || body.async || body.generator) return undefined;
	const inner = body.body as AnyNode | undefined;
	if (inner?.type !== 'BlockStatement') return inner;
	const statements = asNodes(inner.body);
	return statements.length === 1 && statements[0]!.type === 'ReturnStatement'
		? (statements[0]!.argument as AnyNode | undefined)
		: undefined;
}

// A name the body declares could shadow the value it reads; such a body is left to run.
function declaresNames(node: AnyNode): boolean {
	let declares = false;
	const visit = (current: AnyNode) => {
		if (
			current.type === 'ArrowFunctionExpression' ||
			current.type === 'FunctionExpression' ||
			current.type === 'VariableDeclaration' ||
			current.type === 'AssignmentExpression' ||
			current.type === 'UpdateExpression'
		)
			declares = true;
		for (const [key, child] of Object.entries(current)) {
			if (declares || key === 'loc' || key === 'range' || key === 'parent') continue;
			if (Array.isArray(child)) {
				for (const item of child) if (isNode(item)) visit(item);
			} else if (isNode(child)) visit(child);
		}
	};
	visit(node);
	return declares;
}

function referenceName(node: AnyNode | undefined): string | undefined {
	const current = unwrapTypeAssertion(node);
	return current?.type === 'Identifier' ? (getIdentifierName(current) ?? undefined) : undefined;
}

function dependencySource(dependency: SemanticGraphDependency): string {
	return dependency.local.name;
}

function sameSubject(a: Subject, b: Subject): boolean {
	return a.graphNodeId === b.graphNodeId && a.path.join('.') === b.path.join('.');
}

function fixedString(node: AnyNode | undefined): string | undefined {
	const current = unwrapTypeAssertion(node);
	if (current?.type === 'Literal' && typeof current.value === 'string') return current.value;
	if (current?.type === 'TemplateLiteral' && asNodes(current.expressions).length === 0)
		return String(
			(asNodes(current.quasis)[0]?.value as { cooked?: string } | undefined)?.cooked ?? '',
		);
	return undefined;
}

function fixedKeys(node: AnyNode, state: WalkState): ReadonlyArray<string> {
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
