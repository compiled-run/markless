import { getIdentifierName, unwrapTypeAssertion, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { leadingName } from '../../artifact-helpers/names.ts';
import type { SemanticPropTest } from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { PROTOCOL_PROP_GRAPH_NODE_PREFIX } from '@markless/serializer';
import { memberReadPath } from './composite-reads.ts';
import type { WalkState } from './types.ts';

const COMPARE = new Set(['===', '!==', '==', '!=']);
const LOGICAL = new Set(['&&', '||', '??']);

type LeafRead = (node: AnyNode, state: WalkState) => SemanticPropTest | undefined;

/** `propTestOf` for a test that also reads component state, each state written as its constant start; empty when it reads none. */
export function startTestOf(
	node: AnyNode | undefined,
	state: WalkState,
): { readonly startTest?: SemanticPropTest } {
	let readsState = false;
	const startTest = propTestOf(node, state, (leaf) => {
		const start = stateStart(leaf, state);
		readsState ||= start !== undefined;
		return start ?? propRead(leaf, state);
	});
	return startTest && readsState ? { startTest } : {};
}

function stateStart(node: AnyNode, state: WalkState): SemanticPropTest | undefined {
	const componentName = state.currentComponentName;
	const resolved = resolveGraphPath(
		memberReadPath(node) ?? expressionSource(node, state.source),
		graphBindingMap(state.graph, state.currentSharedDefinitionId, componentName),
		semanticAliasMap(state.graph, state.currentSharedDefinitionId, componentName),
	);
	const binding = resolved?.binding;
	if (binding?.kind !== 'state' || !binding.initialValueKnown || binding.storage || binding.sharedDefinitionId)
		return undefined;
	let value = binding.initialValue;
	for (const key of resolved!.path) {
		if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
		value = (value as Record<string, unknown>)[key];
	}
	return { kind: 'value', value };
}

/** A branch test over the component's props and literals only; undefined when it reads anything else. */
export function propTestOf(
	node: AnyNode | undefined,
	state: WalkState,
	readLeaf: LeafRead = propRead,
): SemanticPropTest | undefined {
	const test = unwrapTypeAssertion(node);
	if (!test || !state.currentComponentName) return undefined;
	switch (test.type) {
		case 'ChainExpression':
			return propTestOf(test.expression as AnyNode | undefined, state, readLeaf);
		case 'Literal':
			return test.value === null || typeof test.value !== 'object'
				? { kind: 'value', value: test.value }
				: undefined;
		case 'Identifier':
			if (getIdentifierName(test) === 'undefined')
				return bindsName(state, 'undefined')
					? undefined
					: { kind: 'value', value: undefined };
			return readLeaf(test, state);
		case 'MemberExpression':
			return readLeaf(test, state);
		case 'UnaryExpression': {
			if (test.operator !== '!') return undefined;
			const operand = propTestOf(test.argument as AnyNode | undefined, state, readLeaf);
			return operand && { kind: 'not', operand };
		}
		case 'BinaryExpression':
		case 'LogicalExpression': {
			const operator = String(test.operator);
			const left = propTestOf(test.left as AnyNode | undefined, state, readLeaf);
			const right = left && propTestOf(test.right as AnyNode | undefined, state, readLeaf);
			if (!left || !right) return undefined;
			if (test.type === 'BinaryExpression' && COMPARE.has(operator))
				return { kind: 'compare', operator: operator as '===', left, right };
			if (test.type === 'LogicalExpression' && LOGICAL.has(operator))
				return { kind: 'logical', operator: operator as '&&', left, right };
			return undefined;
		}
		default:
			return undefined;
	}
}

function propRead(node: AnyNode, state: WalkState): SemanticPropTest | undefined {
	const source = memberReadPath(node) ?? expressionSource(node, state.source);
	const componentName = state.currentComponentName;
	const aliases = semanticAliasMap(state.graph, state.currentSharedDefinitionId, componentName);
	const root = leadingName(source);
	const alias = root ? aliases.get(root) : undefined;
	// A destructuring default replaces an absent prop, and a reassignable alias may not hold the prop at all.
	if (alias && (alias.defaultSource !== undefined || alias.declarationKind !== 'const'))
		return undefined;
	const resolved = resolveGraphPath(
		source,
		graphBindingMap(state.graph, state.currentSharedDefinitionId, componentName),
		aliases,
	);
	if (
		!resolved ||
		resolved.binding.kind !== 'prop' ||
		!resolved.binding.id.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX) ||
		resolved.path.length === 0
	)
		return undefined;
	// A default anywhere on the prop's path stands in when the caller omits it, whichever alias reads it.
	const overlaps = (path: ReadonlyArray<string>) =>
		path.every((key, index) => index >= resolved.path.length || resolved.path[index] === key);
	if (
		state.graph.componentPropBindings.some(
			(binding) =>
				binding.componentName === componentName &&
				binding.defaultSource !== undefined &&
				overlaps(binding.propPath),
		)
	)
		return undefined;
	return { kind: 'prop', path: resolved.path };
}

function bindsName(state: WalkState, name: string): boolean {
	const componentName = state.currentComponentName;
	const inScope = (owner: string | undefined) => owner === undefined || owner === componentName;
	return (
		state.graph.graphBindings.some(
			(binding) => binding.name === name && inScope(binding.componentName),
		) ||
		state.graph.aliases.some((alias) => alias.name === name && inScope(alias.componentName)) ||
		state.graph.localDeclarations.some(
			(local) => local.name === name && inScope(local.componentName),
		) ||
		state.graph.componentPropBindings.some(
			(binding) => binding.localName === name && binding.componentName === componentName,
		)
	);
}
