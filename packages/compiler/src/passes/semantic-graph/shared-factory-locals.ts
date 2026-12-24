// What a shared() factory declares beside its state: functions and fixed values its methods and returned object use.
import { asNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import type { WalkState } from './types.ts';

export function isFunctionValue(node: AnyNode | undefined): boolean {
	return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
}

export type FactoryLocal = {
	readonly kind: 'function' | 'value' | 'object';
	/** The function, or the initializer. */
	readonly node: AnyNode;
	/** The declaration as a statement of its own. */
	readonly source: string;
	readonly start: number;
	readonly end: number;
};

export function factoryLocals(
	factory: AnyNode | undefined,
	state: WalkState,
): ReadonlyMap<string, FactoryLocal> {
	const locals = new Map<string, FactoryLocal>();
	const body = factory?.body as AnyNode | undefined;
	if (body?.type !== 'BlockStatement') return locals;
	for (const statement of asNodes(body.body)) {
		if (statement.type === 'FunctionDeclaration') {
			const name = getIdentifierName(statement.id as AnyNode | undefined);
			if (name) locals.set(name, local('function', statement, statement, expressionSource(statement, state.source)));
			continue;
		}
		if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const') continue;
		for (const declarator of asNodes(statement.declarations)) {
			const name = getIdentifierName(declarator.id as AnyNode | undefined);
			const init = declarator.init as AnyNode | undefined;
			if (!name || !init) continue;
			const kind = isFunctionValue(init)
				? 'function'
				: init.type === 'ObjectExpression'
					? 'object'
					: isFixedValue(init)
						? 'value'
						: undefined;
			if (kind)
				locals.set(
					name,
					local(kind, init, declarator, `const ${expressionSource(declarator, state.source)};`),
				);
		}
	}
	return locals;
}

function local(kind: FactoryLocal['kind'], node: AnyNode, declared: AnyNode, source: string): FactoryLocal {
	return { kind, node, source, start: declared.start as number, end: declared.end as number };
}

/** A primitive written out: every copy of it is the same value. */
export function isFixedValue(node: AnyNode): boolean {
	switch (node.type) {
		case 'Literal':
			return node.regex === undefined;
		case 'TemplateLiteral':
			return asNodes(node.expressions).every(isFixedValue);
		case 'UnaryExpression':
			return isFixedValue(node.argument as AnyNode);
		case 'BinaryExpression':
			return isFixedValue(node.left as AnyNode) && isFixedValue(node.right as AnyNode);
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'ParenthesizedExpression':
			return isFixedValue(node.expression as AnyNode);
		default:
			return false;
	}
}

/** The factory's functions and fixed values `node` uses, with what those use, in the order they are declared. */
export function localsUsedBy(
	node: AnyNode,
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
			if (!found || found.kind === 'object' || used.has(found) || !declared) continue;
			if (declared.start < found.start || declared.end > found.end) continue;
			used.add(found);
			visit(found);
		}
	};
	visit({ start: node.start as number, end: node.end as number });
	return [...used].sort((left, right) => left.start - right.start);
}

/** The name `node` has when it is bound to a function this file or another declares outside the factory. */
export function moduleFunctionName(node: AnyNode, state: WalkState): string | undefined {
	const name = getIdentifierName(node);
	if (!name) return undefined;
	const module = state.semantic();
	const binding = module.references.find(({ node: at }) => at.start === node.start)?.binding;
	if (!binding || binding.scope !== module.rootScope) return undefined;
	if (binding.import) return name;
	const declared = binding.declarations[0] as unknown as AnyNode | undefined;
	const parent = declared && (module.parentOf(declared as never) as AnyNode | null);
	if (parent?.type === 'FunctionDeclaration') return name;
	const init = parent?.type === 'VariableDeclarator' ? (parent.init as AnyNode | null) : null;
	return init && isFunctionValue(init) ? name : undefined;
}

/** A function written as a method of the returned object, holding a copy of the factory's locals it uses. */
export function methodSource(
	name: string,
	value: AnyNode,
	used: ReadonlyArray<FactoryLocal>,
	state: WalkState,
): string {
	const body = value.body as AnyNode;
	const parameters = asNodes(value.params)
		.map((parameter) => expressionSource(parameter, state.source))
		.join(', ');
	const helpers = used.map(({ source }) => source).join(' ');
	const text = expressionSource(body, state.source);
	const block =
		body.type === 'BlockStatement' ? `{${helpers} ${text.slice(1)}` : `{${helpers} return (${text}); }`;
	return `${value.async === true ? 'async ' : ''}${name}(${parameters}) ${block}`;
}
