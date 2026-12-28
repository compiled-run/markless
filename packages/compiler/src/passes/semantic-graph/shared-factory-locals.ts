// What a shared() factory declares beside its state: functions and fixed values its methods and returned object use.
import type { Expression, Node, ObjectExpression, VariableDeclarator } from '@markless/yuku/yuku';
import { asNodes, childNodes, getIdentifierName, isFunctionExpressionNode, isFunctionNode, type FunctionNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { moduleFunctionWrites } from './collect-expressions.ts';
import type { WalkState } from './types.ts';

type FactoryLocalValue =
	| { readonly kind: 'object'; readonly node: ObjectExpression }
	/** `'once'`: a value only the run that made it has, such as what a call returned. */
	| { readonly kind: 'function'; readonly node: FunctionNode }
	| { readonly kind: 'value' | 'once'; readonly node: Expression };

export type FactoryLocal = FactoryLocalValue & {
	/** Every copy of the declaration gives the same value, so what uses it can hold one. */
	readonly copies: boolean;
	readonly name: string;
	/** The declaration as a statement of its own. */
	readonly source: string;
	readonly start: number;
	readonly end: number;
};

export function factoryLocals(
	factory: FunctionNode | undefined,
	state: WalkState,
): ReadonlyMap<string, FactoryLocal> {
	const locals = new Map<string, FactoryLocal>();
	const body = factory?.body;
	if (body?.type !== 'BlockStatement') return locals;
	for (const statement of body.body) {
		if (statement.type === 'FunctionDeclaration') {
			const name = getIdentifierName(statement.id);
			if (name)
				locals.set(name, {
					kind: 'function',
					node: statement,
					copies: true,
					name,
					source: expressionSource(statement, state.source),
					start: statement.start,
					end: statement.end,
				});
			continue;
		}
		if (statement.type !== 'VariableDeclaration') continue;
		for (const declarator of statement.declarations) {
			const name = getIdentifierName(declarator.id);
			const { init } = declarator;
			if (!name || !init) continue;
			const copies =
				(statement.kind === 'const' || !isReassigned(declarator, state)) &&
				isConstantValue(init, locals, state) &&
				!isChanged(declarator, init, state);
			locals.set(name, {
				...localValue(init, copies),
				copies,
				name,
				source: `const ${expressionSource(declarator, state.source)};`,
				start: declarator.start,
				end: declarator.end,
			});
		}
	}
	return locals;
}

function localValue(node: Expression, copies: boolean): FactoryLocalValue {
	if (node.type === 'ObjectExpression') return { kind: 'object', node };
	if (!copies) return { kind: 'once', node };
	return isFunctionExpressionNode(node) ? { kind: 'function', node } : { kind: 'value', node };
}

function isReassigned({ id }: VariableDeclarator, state: WalkState): boolean {
	return state
		.semantic()
		.references.some(({ binding, isWrite }) => isWrite && binding?.declarations[0]?.start === id.start);
}

const PRIMITIVE_RESULTS: ReadonlySet<Node['type']> = new Set(['Literal', 'TemplateLiteral', 'UnaryExpression', 'BinaryExpression']);

// A list or object that is changed in one place would keep its old content in the copies.
function isChanged({ id }: VariableDeclarator, init: Expression, state: WalkState): boolean {
	if (PRIMITIVE_RESULTS.has(init.type) || isFunctionExpressionNode(init)) return false;
	const binding = state.semantic().bindings.find(({ declarations }) => declarations[0]?.start === id.start);
	const held =
		init.type === 'ArrayExpression'
			? asNodes(init.elements)
			: init.type === 'ObjectExpression'
				? init.properties.map((property) => (property.type === 'Property' ? property.value : property))
				: [init];
	const flat = held.every((value) => PRIMITIVE_RESULTS.has(value.type));
	return !!binding && moduleFunctionWrites(state).changesValue(binding, flat);
}

/** A value every copy of the expression gives again: written out, or made of the file's own values and `locals` that are. */
export function isConstantValue(
	node: Node,
	locals: ReadonlyMap<string, FactoryLocal>,
	state: WalkState,
): boolean {
	const constant = (child: Node) => isConstantValue(child, locals, state);
	switch (node.type) {
		case 'Literal':
			// A `g` or `y` pattern remembers where it stopped.
			return !('regex' in node) || !/[gy]/.test(node.regex.flags);
		case 'ArrowFunctionExpression':
		case 'FunctionExpression':
			return true;
		case 'Identifier':
			return isConstantName(node, locals, state);
		case 'TemplateLiteral':
			return node.expressions.every(constant);
		case 'UnaryExpression':
			return node.operator !== 'delete' && constant(node.argument);
		case 'BinaryExpression':
		case 'LogicalExpression':
			return constant(node.left) && constant(node.right);
		case 'ConditionalExpression':
			return constant(node.test) && constant(node.consequent) && constant(node.alternate);
		case 'MemberExpression':
			return constant(node.object) && (!node.computed || constant(node.property));
		case 'ArrayExpression':
			return asNodes(node.elements).every(constant);
		case 'ObjectExpression':
			return node.properties.every((property) =>
				property.type === 'SpreadElement'
					? constant(property.argument)
					: property.kind === 'init' &&
						(!property.computed || constant(property.key)) &&
						constant(property.value),
			);
		case 'SpreadElement':
			return constant(node.argument);
		case 'ChainExpression':
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
		case 'ParenthesizedExpression':
			return constant(node.expression);
		default:
			return false;
	}
}

function isConstantName(node: Node, locals: ReadonlyMap<string, FactoryLocal>, state: WalkState): boolean {
	const module = state.semantic();
	const binding = module.references.find(({ node: at }) => at.start === node.start)?.binding;
	if (!binding) return getIdentifierName(node) === 'undefined';
	if (binding.scope === module.rootScope) return !binding.references.some(({ isWrite }) => isWrite);
	const found = locals.get(binding.name);
	const declared = binding.declarations[0];
	return (
		!!found &&
		found.copies &&
		!!declared &&
		declared.start >= found.start &&
		declared.end <= found.end
	);
}

/** The factory's functions and values `node` uses, with what those use, in the order they are declared. One that has no copy is left out. */
export function localsUsedBy(
	node: Node,
	locals: ReadonlyMap<string, FactoryLocal>,
	state: WalkState,
): ReadonlyArray<FactoryLocal> {
	const used = new Set<FactoryLocal>();
	const visit = (within: { readonly start: number; readonly end: number }) => {
		for (const { binding, inTypePosition, node: reference } of state.semantic().references) {
			if (inTypePosition || !binding) continue;
			if (reference.start < within.start || reference.end > within.end) continue;
			const found = locals.get(binding.name);
			const declared = binding.declarations[0];
			if (!found?.copies || used.has(found) || !declared) continue;
			if (declared.start < found.start || declared.end > found.end) continue;
			used.add(found);
			visit(found);
		}
	};
	visit({ start: node.start, end: node.end });
	return [...used].sort((left, right) => left.start - right.start);
}

const OWN_THIS: ReadonlySet<Node['type']> = new Set(['FunctionExpression', 'FunctionDeclaration', 'ClassExpression', 'ClassDeclaration']);

/** The first `this` a returned method or getter reads for itself. */
export function readsOwnThis(node: Node | null | undefined): Node | undefined {
	if (!node) return undefined;
	if (node.type === 'ThisExpression') return node;
	for (const child of childNodes(node)) {
		const found = OWN_THIS.has(child.type) ? undefined : readsOwnThis(child);
		if (found) return found;
	}
	return undefined;
}

/** The name `node` has when it is bound to a function declared outside the factory; `'unknown'` for an import the build knows no function for. */
export function moduleFunctionName(node: Node, state: WalkState): { readonly name: string } | 'unknown' | undefined {
	const name = getIdentifierName(node);
	if (!name) return undefined;
	const module = state.semantic();
	const binding = module.references.find(({ node: at }) => at.start === node.start)?.binding;
	if (!binding || binding.scope !== module.rootScope) return undefined;
	if (binding.import) return importedFunction(name, state);
	const [declared] = binding.declarations;
	const parent = declared && module.parentOf(declared);
	if (parent?.type === 'FunctionDeclaration') return { name };
	const init = parent?.type === 'VariableDeclarator' ? parent.init : null;
	return isFunctionExpressionNode(init) ? { name } : undefined;
}

function importedFunction(name: string, state: WalkState): { readonly name: string } | 'unknown' {
	const imported = state.graph.moduleImports.find(({ localName }) => localName === name);
	if (!imported) return 'unknown';
	const facts = state.importedFunctionWrites[imported.source];
	// The host answers with the module's facts and compiles again.
	if (!facts) {
		const requests = (state.graph.importedFunctionWriteRequests ??= []);
		if (!requests.includes(imported.source)) requests.push(imported.source);
		return { name };
	}
	const exported = imported.importedName ?? 'default';
	const known = imported.kind !== 'namespace' && Object.hasOwn(facts, exported) && !('members' in facts[exported]!);
	return known ? { name } : 'unknown';
}

/** Whether `node` declares a name that the copies of `used` declare or read. */
export function hidesNamesOf(node: Node, used: ReadonlyArray<FactoryLocal>, state: WalkState): boolean {
	const module = state.semantic();
	const within = (at: { readonly start: number; readonly end: number }, span: { readonly start: number; readonly end: number }) =>
		at.start >= span.start && at.end <= span.end;
	const names = new Set(
		module.references.flatMap(({ node: at, name }) => (used.some((entry) => within(at, entry)) ? [name] : [])),
	);
	for (const { node: declared } of used) {
		const parent = module.parentOf(declared);
		const name = parent?.type === 'VariableDeclarator' ? getIdentifierName(parent.id) : null;
		if (name) names.add(name);
		const own = isFunctionNode(declared) ? getIdentifierName('id' in declared ? declared.id : null) : null;
		if (own) names.add(own);
	}
	return module.bindings.some(({ name, declarations }) => names.has(name) && declarations.some((at) => within(at, node)));
}

/** A function written as a method of the returned object, holding a copy of the factory's locals it uses. */
export function methodSource(
	name: string,
	value: FunctionNode,
	used: ReadonlyArray<FactoryLocal>,
	state: WalkState,
): string {
	const { body } = value;
	if (!body) return expressionSource(value, state.source);
	const parameters = value.params
		.map((parameter) => expressionSource(parameter, state.source))
		.join(', ');
	const helpers = used.map(({ source }) => source).join(' ');
	const text = expressionSource(body, state.source);
	const async = value.async ? 'async ' : '';
	// The copied functions keep the names they had, whatever the method calls its own.
	if (used.length > 0 && hidesNamesOf(value, used, state))
		return `${async}${name}(...values) {${helpers} return (${async}(${parameters}) => ${body.type === 'BlockStatement' ? text : `(${text})`})(...values); }`;
	const block =
		body.type === 'BlockStatement' ? `{${helpers} ${text.slice(1)}` : `{${helpers} return (${text}); }`;
	return `${async}${name}(${parameters}) ${block}`;
}

/** `() => count * step`, holding a copy of the factory's locals it uses. */
export function computedSource(body: Node, used: ReadonlyArray<FactoryLocal>, state: WalkState): string {
	const helpers = used.map(({ source }) => source).join(' ');
	const async = isFunctionNode(body) && body.async ? 'async ' : '';
	return `${async}() => {${helpers} return (${expressionSource(body, state.source)})(); }`;
}
