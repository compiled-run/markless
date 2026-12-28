import type { Node } from '@markless/yuku/yuku';
import { getIdentifierName, walkNode } from '../../ast/nodes.ts';
import type { SemanticComponentRowRead } from '../../artifacts.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import type { WalkState } from './types.ts';

/** Whether an expression reads an enclosing `@for` row's item or index anywhere in it. */
export function readsRowItem(expression: Node, state: WalkState): boolean {
	let reads = rowItemRead(expression, state) !== null;
	walkNode(expression, (child) => {
		if (!reads && child.type === 'Identifier' && rowItemRead(child, state)) reads = true;
	});
	return reads;
}

/** The enclosing `@for` row an expression reads as a plain member path (`row`, `row.id`, `row?.owner.name`), or null. */
export function rowItemRead(expression: Node, state: WalkState): SemanticComponentRowRead | null {
	const path: string[] = [];
	let current: Node = expression.type === 'ChainExpression' ? expression.expression : expression;
	while (current.type === 'MemberExpression') {
		const property = current.computed ? null : getIdentifierName(current.property);
		if (!property) return null;
		path.unshift(property);
		current = current.object;
	}
	if (current.type !== 'Identifier') return null;
	const root = current.name;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, current.start);
	if (symbolId === null) return null;
	const scope = semantic.bindings[symbolId]!.scope;
	for (const repeatId of [...state.currentKeyedRepeatScopeIds].reverse()) {
		const repeat = state.graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
		const header = state.keyedRepeatItemSpans.get(repeatId);
		if (!repeat || !header) continue;
		// The row's names are the bindings its header declares; a same-named local elsewhere is not the row.
		const declared = semantic.bindings.find((binding) => {
			const start = binding.declarations[0]?.start;
			return typeof start === 'number' && start >= header.start && start < header.end;
		});
		if (declared?.scope.id !== scope.id) continue;
		if (repeat.itemName === root) return { repeatId, path };
		if (repeat.indexName === root) return path.length === 0 ? { repeatId, path, index: true } : null;
		const alias = repeat.itemAliases?.find((candidate) => candidate.name === root);
		if (alias) return { repeatId, path: [...alias.path, ...path] };
	}
	return null;
}

/** Whether an expression is the enclosing `@for` row's key, or a text joined from it and written texts. */
export function readsRowKeyOnly(expression: Node, state: WalkState): boolean {
	if (expression.type === 'Literal') return true;
	if (expression.type === 'TemplateLiteral')
		return expression.expressions.every((part) => readsRowKeyOnly(part, state));
	if (expression.type === 'BinaryExpression' && expression.operator === '+')
		return readsRowKeyOnly(expression.left, state) && readsRowKeyOnly(expression.right, state);
	const read = rowItemRead(expression, state);
	const repeat = read && state.graph.keyedRepeats.find((candidate) => candidate.id === read.repeatId);
	return (
		!!repeat &&
		!read.index &&
		!repeat.indexKey &&
		!repeat.keyParts &&
		read.path.length === repeat.keyPath.length &&
		read.path.every((key, at) => key === repeat.keyPath[at])
	);
}
