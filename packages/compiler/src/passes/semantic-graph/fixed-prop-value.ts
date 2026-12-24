import type { AnyNode } from '../../ast/nodes.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import type { SemanticComponentPropBinding } from '../../artifacts.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { expressionReadNames } from './collect-expressions.ts';
import { findSharedInstance, resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { inlineRenderLocals } from './render-local-inline.ts';
import type { WalkState } from './types.ts';

/**
 * Whether a component prop the parent works out with plain code keeps the value it rendered with: it reads
 * module values, globals and body consts over them, and no graph value the browser can change. A page's own
 * props count as fixed, since the router renders a page anew rather than changing them, unless a query-only
 * navigation updates the page in place.
 */
export function fixedPropValue(
	expression: AnyNode,
	state: WalkState,
): Pick<Extract<SemanticComponentPropBinding, { readonly fixedReads?: unknown }>, 'fixedReads'> | null {
	const inlined = inlineRenderLocals(expression, state);
	if (inlined.kind !== 'inlined') return null;
	const pageProps =
		state.routeRoot &&
		state.graph.pageQueryInPlace !== true &&
		state.graph.components.find((component) => component.name === state.currentComponentName)
			?.exportName === 'default';
	const nodes = [expression, ...inlined.definitions];
	const fixed = nodes.every((node) =>
		expressionReadNames(node, state).every(
			(name) => inlined.names.has(name) || readsFixedName(name, state, pageProps),
		),
	);
	if (!fixed) return null;
	const dependencies = nodes.flatMap((node) => collectGraphDependencies(node, state));
	return dependencies.length > 0
		? { fixedReads: { functionSource: `() => (${inlined.source})`, writtenAt: expression.start as number, dependencies } }
		: {};
}

function readsFixedName(name: string, state: WalkState, pageProps: boolean): boolean {
	const graph = resolveGraphPath(
		name,
		graphBindingMap(
			state.graph,
			state.currentSharedDefinitionId,
			state.currentComponentName ?? undefined,
		),
		semanticAliasMap(
			state.graph,
			state.currentSharedDefinitionId,
			state.currentComponentName ?? undefined,
		),
	);
	if (graph) return pageProps && graph.binding.kind === 'prop';
	return (
		!resolveSharedInstanceGraphPath(name, state.graph, state.currentComponentName) &&
		!findSharedInstance(name, state.graph, state.currentComponentName)
	);
}
