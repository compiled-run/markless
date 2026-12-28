import type { Identifier, Node } from '@markless/yuku/yuku';
import { isFunctionNode } from '../../ast/nodes.ts';
import { leadingName } from '../../artifact-helpers/names.ts';
import { graphBindingMap, semanticAliasMap } from '../../artifact-helpers/graph-paths.ts';
import { readRoot, resolvedSymbolAt } from './collect-expressions.ts';
import { findSharedInstance } from './collect-shared.ts';
import { nestedTemplateScopes } from './render-local-inline.ts';
import type { ModuleBinding } from './shared-ast.ts';
import type { WalkState } from './types.ts';

// A row, an arm and a nested `@{ ... }` may declare a name the component's state, props or shared values also have.

const bodyBindings = new WeakMap<WalkState, ReadonlyMap<string, ReadonlyArray<ModuleBinding>>>();

function bindingsOfNestedBodies(
	state: WalkState,
): ReadonlyMap<string, ReadonlyArray<ModuleBinding>> {
	const cached = bodyBindings.get(state);
	if (cached) return cached;
	const byName = new Map<string, ModuleBinding[]>();
	const spans = nestedTemplateScopes(state);
	const semantic = state.semantic();
	for (const binding of spans.length > 0 ? semantic.bindings : []) {
		const declared = binding.declarations[0];
		if (!declared || binding.scope.kind === 'module') continue;
		const ancestors = [...semantic.ancestors(declared)];
		if (
			!ancestors.some(
				({ type }) => type === 'VariableDeclaration' || type === 'FunctionDeclaration',
			)
		)
			continue;
		const holder = ancestors.find(
			(node) =>
				isFunctionNode(node) &&
				!(node.type === 'FunctionDeclaration' && node.id === declared),
		);
		if (
			!spans.some(
				(span) =>
					span.start <= declared.start &&
					declared.end <= span.end &&
					(!holder || holder.start <= span.start),
			)
		)
			continue;
		byName.set(binding.name, [...(byName.get(binding.name) ?? []), binding]);
	}
	bodyBindings.set(state, byName);
	return byName;
}

function hidesGraphName({ declarations }: ModuleBinding, name: string, state: WalkState): boolean {
	if (state.graphDeclarations.has(declarations[0]!.start)) return false;
	const scope = [
		state.graph,
		state.currentSharedDefinitionId,
		state.currentComponentName ?? undefined,
	] as const;
	return (
		graphBindingMap(...scope).has(name) ||
		semanticAliasMap(...scope).has(name) ||
		findSharedInstance(name, state.graph, state.currentComponentName) !== null
	);
}

/** Whether what `node` reads starts at a const of a row or an arm that hides state, a prop or a shared value of the same name. */
export function readsHidingName(node: Node, state: WalkState): boolean {
	const root = readRoot(node);
	if (root.type !== 'Identifier') return false;
	const own = bindingsOfNestedBodies(state).get(root.name);
	if (!own) return false;
	const symbolId = resolvedSymbolAt(state.semantic(), root.start);
	const binding = own.find(({ id }) => id === symbolId);
	return !!binding && hidesGraphName(binding, root.name, state);
}

/** Whether the const declared at `name` in a row or an arm hides state, a prop or a shared value of the same name. */
export function declaresHidingName(name: Identifier, state: WalkState): boolean {
	const binding = bindingsOfNestedBodies(state)
		.get(name.name)
		?.find(({ declarations }) => declarations[0]!.start === name.start);
	return !!binding && hidesGraphName(binding, name.name, state);
}

/** The same question for a name the walk stands at, where only its text is at hand. */
export function bodyHidesName(source: string, state: WalkState): boolean {
	const name = leadingName(source);
	const at = state.walkedAt;
	const own = name && at !== null ? bindingsOfNestedBodies(state).get(name) : undefined;
	return !!own?.some(
		(binding) =>
			binding.scope.node.start <= at! &&
			at! < binding.scope.node.end &&
			hidesGraphName(binding, name!, state),
	);
}
