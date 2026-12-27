import type { Node, VariableDeclarator } from '@markless/yuku/yuku';
import { getIdentifierName, isFunctionNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { findAll, type AnalyzedModule } from '../../js-ast.ts';
import type { WalkState } from './types.ts';

type Binding = AnalyzedModule['bindings'][number];

const within = (inner: Node, outer: Node) => inner.start >= outer.start && inner.end <= outer.end;

/** `let count = state(0)` for the plain variable `count` a handler changes; null for one nothing changes. */
export function changedLocalAsState(name: string, handler: Node, state: WalkState): string | null {
	const read = localRead(name, handler, state);
	if (!read?.binding.references.some((reference) => reference.isWrite)) return null;
	const { id, init } = read.declared;
	return id.type === 'Identifier' && init && !isFunctionNode(init)
		? asState(name, init, state.source)
		: null;
}

export type UndeclaredCall = {
	readonly call: Node;
	readonly callee: string;
	/** Set when the handler calls one part of the result and the page shows another. */
	readonly changes: {
		readonly name: string;
		readonly spelled: string;
		readonly by: string;
	} | null;
};

/** The call behind a handler's `const [a, b] = make()` when the file neither declares nor imports `make`. */
export function undeclaredCallOf(
	name: string,
	handler: Node,
	state: WalkState,
): UndeclaredCall | null {
	const read = localRead(name, handler, state);
	const call = read?.declared.init;
	if (!read || read.declared.id.type === 'Identifier' || call?.type !== 'CallExpression')
		return null;
	const callee = getIdentifierName(call.callee);
	const module = state.semantic();
	const known = module.references.find(({ node }) => node.start === call.callee.start)?.binding;
	if (!callee || known) return null;

	const calls = findAll(module.program, 'CallExpression').filter((node) => within(node, handler));
	const isCalled = ({ references }: Binding) =>
		references.some(
			({ node }) =>
				node.start === handler.start ||
				calls.some(
					(made) => made.type === 'CallExpression' && made.callee.start === node.start,
				),
		);
	const parts = module.bindings.filter(({ declarations }) =>
		declarations.some((id) => within(id, read.declared.id)),
	);
	const by = parts.find(isCalled);
	const shown = parts.find(
		(part) => part !== by && part.references.some(({ node }) => !within(node, handler)),
	);
	const initial = call.arguments.length === 1 ? call.arguments[0] : undefined;
	return {
		call,
		callee,
		changes:
			by && shown
				? {
						name: shown.name,
						by: by.name,
						spelled: asState(shown.name, initial, state.source),
					}
				: null,
	};
}

function localRead(name: string, handler: Node, state: WalkState) {
	const module = state.semantic();
	const binding = module.references.find(
		(reference) => reference.name === name && within(reference.node, handler),
	)?.binding;
	const declared = findAll(module.program, 'VariableDeclarator').find(
		(node): node is VariableDeclarator =>
			node.type === 'VariableDeclarator' &&
			binding?.declarations.some((id) => within(id, node.id)) === true,
	);
	return binding && declared ? { binding, declared } : null;
}

function asState(name: string, initial: Node | undefined, source: string): string {
	const written = initial && !isFunctionNode(initial) ? expressionSource(initial, source) : '...';
	return `let ${name} = state(${written.length > 40 || written.includes('\n') ? '...' : written})`;
}
