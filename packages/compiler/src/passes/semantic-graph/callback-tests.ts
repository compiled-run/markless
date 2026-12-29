import { PROTOCOL_PROPS_GRAPH_NODE_ID } from '@markless/serializer';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	templateReadPath,
} from '../../artifact-helpers/graph-paths.ts';
import type { SemanticGraphArtifact } from '../../artifacts.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import { SSR_CALLBACKS_PROP_NAME } from '../public-render/shared.ts';
import type { CalledProps } from './level-callbacks.ts';
import { bodyPropReads, renderPropCalls } from './render-prop-calls.ts';
import type { WalkState } from './types.ts';

type CallbackTests = NonNullable<SemanticGraphArtifact['callbackTests']>;

/**
 * A component is handed the id of a callback, not the function, so `onPick ? … : …`
 * reads the id: it is there exactly when a callback was given.
 */
export function readGivenCallbacks(state: WalkState, called: CalledProps): void {
	const { graph } = state;
	const semantic = state.semantic();
	const components = semantic.program.body.flatMap((statement) => getComponentFunction(statement) ?? []);
	const refused = new Map(
		components.map(({ name, node }) => [name, new Set(renderPropCalls(node, state).map(({ prop }) => prop))]),
	);
	const tests = new Map<string, Set<string>>();
	const tested = (componentName: string | undefined, graphNodeId: string, path: ReadonlyArray<string>) => {
		const [name] = path;
		if (!componentName || graphNodeId !== PROTOCOL_PROPS_GRAPH_NODE_ID || path.length !== 1) return false;
		if (!called.get(componentName)?.has(name!) || refused.get(componentName)?.has(name!)) return false;
		tests.set(componentName, (tests.get(componentName) ?? new Set()).add(name!));
		return true;
	};
	const testedSource = (componentName: string | undefined, source: string) => {
		if (!componentName || !called.has(componentName)) return;
		const resolved = resolveGraphPath(
			source,
			graphBindingMap(graph, null, componentName),
			semanticAliasMap(graph, null, componentName),
		);
		if (resolved) tested(componentName, resolved.binding.id, resolved.path);
	};
	graph.graphBindings = graph.graphBindings.map((binding) =>
		binding.kind === 'computed' && binding.dependencies
			? {
					...binding,
					dependencies: binding.dependencies.map((read) =>
						tested(binding.componentName, read.graphNodeId, read.path)
							? { ...read, path: [SSR_CALLBACKS_PROP_NAME, ...read.path] }
							: read,
					),
				}
			: binding,
	);
	for (const site of graph.branchSites)
		if (!site.testComputedGraphNodeId && site.testSource) testedSource(site.componentName, site.testSource);
	for (const read of graph.templateReads)
		if (!read.computedGraphNodeId && choosesValue(read.target)) testedSource(read.componentName, templateReadPath(read));
	for (const { name, node } of components)
		if (called.has(name))
			for (const prop of bodyPropReads(node, semantic)) tested(name, PROTOCOL_PROPS_GRAPH_NODE_ID, [prop]);
	if (tests.size > 0)
		graph.callbackTests = Object.fromEntries([...tests].map(([name, props]) => [name, [...props].sort()]));
}

/** Whether a template read only picks between two written values. */
export function choosesValue(target: SemanticGraphArtifact['templateReads'][number]['target']): boolean {
	return 'trueValue' in target && target.trueValue !== undefined;
}

/** Where a component's test finds the prop at this path: a callback's id, or the prop itself. */
export function testedPropPath(
	callbackTests: CallbackTests | undefined,
	componentName: string | undefined,
	graphNodeId: string,
	path: ReadonlyArray<string>,
): ReadonlyArray<string> {
	return componentName &&
		graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID &&
		path.length === 1 &&
		callbackTests?.[componentName]?.includes(path[0]!)
		? [SSR_CALLBACKS_PROP_NAME, ...path]
		: path;
}
