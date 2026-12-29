import { PROTOCOL_PROPS_GRAPH_NODE_ID } from '@markless/serializer';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
	templateReadPath,
} from '../../artifact-helpers/graph-paths.ts';
import type { SemanticGraphArtifact } from '../../artifacts.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import { SSR_CALLBACKS_PROP_NAME } from '../public-render/shared.ts';
import { mintTemplateExpressionComputed } from './composite-reads.ts';
import type { CalledProps } from './level-callbacks.ts';
import { bodyPropReads, renderPropCalls } from './render-prop-calls.ts';
import type { WalkState } from './types.ts';

/**
 * A component is handed the id of a callback, not the function, so `onPick ? … : …`
 * reads the id first: it is there exactly when a callback was given. The prop itself
 * answers after it, for one that may also hold a plain value.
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
	const answers = new Map<string, string | undefined>();
	const answerTo = (componentName: string | undefined, source: string): string | undefined => {
		if (!componentName || !called.has(componentName)) return undefined;
		const resolved = resolveGraphPath(
			source,
			graphBindingMap(graph, null, componentName),
			semanticAliasMap(graph, null, componentName),
		);
		if (!resolved || !tested(componentName, resolved.binding.id, resolved.path)) return undefined;
		const key = `${componentName}:${resolved.path[0]!}`;
		if (answers.has(key)) return answers.get(key);
		const [name, ...members] = splitStaticGraphPath(source);
		const { currentComponentName } = state;
		state.currentComponentName = componentName;
		const id = mintTemplateExpressionComputed(`!!${source}`, [{ source, local: { name: name!, members } }], state)?.graphNodeId;
		state.currentComponentName = currentComponentName;
		answers.set(key, id);
		return id;
	};
	graph.branchSites = graph.branchSites.map((site) => {
		if (site.kind !== 'if' || site.testComputedGraphNodeId || site.testReadsRowItem || site.armIndexSource !== undefined)
			return site;
		const id = answerTo(site.componentName, site.testReadPath ?? site.testSource);
		return id ? { ...site, testComputedGraphNodeId: id } : site;
	});
	graph.templateReads = graph.templateReads.map((read) => {
		if (read.computedGraphNodeId || !choosesValue(read.target)) return read;
		const id = answerTo(read.componentName, templateReadPath(read));
		return id ? { ...read, computedGraphNodeId: id } : read;
	});
	graph.graphBindings = graph.graphBindings.map((binding) =>
		binding.kind === 'computed' && binding.dependencies
			? {
					...binding,
					dependencies: binding.dependencies.flatMap((read) =>
						tested(binding.componentName, read.graphNodeId, read.path)
							? [{ ...read, path: [SSR_CALLBACKS_PROP_NAME, ...read.path] }, read]
							: [read],
					),
				}
			: binding,
	);
	for (const { name, node } of components)
		if (called.has(name))
			for (const prop of bodyPropReads(node, semantic)) tested(name, PROTOCOL_PROPS_GRAPH_NODE_ID, [prop]);
	if (tests.size > 0)
		graph.callbackTests = Object.fromEntries([...tests].map(([name, props]) => [name, [...props].sort()]));
}

/** Whether a template read only picks between two written values. */
function choosesValue(target: SemanticGraphArtifact['templateReads'][number]['target']): boolean {
	return 'trueValue' in target && target.trueValue !== undefined;
}
