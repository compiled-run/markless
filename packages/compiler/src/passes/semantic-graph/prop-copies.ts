import type { ModuleGraphInterfaceArtifact, PropCopy, SemanticGraphArtifact, SourceSpan } from '../../artifacts.ts';
import { componentEdgeInstanceSegment } from '../../component-edge-instance.ts';
import { graphBindingMap } from '../../artifact-helpers/graph-paths.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import { componentSharedSeedWrite, type SharedInstanceGraph } from './collect-shared.ts';
import { memberRead } from './event-field-reads.ts';
import type { ModuleSemantics } from './shared-ast.ts';

type CopyGraph = SharedInstanceGraph &
	Pick<SemanticGraphArtifact, 'graphBindings' | 'stateWrites' | 'componentEdges' | 'componentPropBindings'>;

/** The shared() fields each component fills from its props, itself or through a component it renders, by component name. */
export function componentPropCopies(
	graph: CopyGraph,
	semantic: () => ModuleSemantics,
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): (componentName: string) => ReadonlyArray<PropCopy> {
	const nodesById = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const propsBehind = (graphNodeId: string, path: ReadonlyArray<string>, seen: ReadonlySet<string> = new Set()): ReadonlyArray<string | undefined> => {
		if (graphNodeId === 'prop:props') return [path[0]];
		if (graphNodeId.startsWith('prop:')) return [graphNodeId.slice('prop:'.length)];
		if (seen.has(graphNodeId)) return [];
		return (nodesById.get(graphNodeId)?.dependencies ?? []).flatMap((read) => propsBehind(read.graphNodeId, read.path, new Set([...seen, graphNodeId])));
	};
	const propsWithin = (componentName: string, { start, end }: SourceSpan): ReadonlyArray<string | undefined> => {
		const nodes = graphBindingMap(graph, null, componentName);
		return semantic().references.flatMap(({ node, binding }) => {
			if (node.start < start || node.end > end || !binding) return [];
			const prop = graph.componentPropBindings.find((declared) => declared.componentName === componentName && declared.localName === binding.name);
			if (prop) return [prop.propPath[0] ?? memberRead(semantic(), node)];
			const named = nodes.get(binding.name);
			return named?.kind === 'computed' ? propsBehind(named.id, []) : [];
		});
	};
	const copiesOf = (componentName: string, above: ReadonlySet<string>): ReadonlyArray<PropCopy> => {
		if (above.has(componentName)) return [];
		const within = new Set([...above, componentName]);
		const own = graph.stateWrites.flatMap((write) => {
			const seed = write.componentName === componentName && write.valueSpan ? componentSharedSeedWrite(write, graph) : null;
			return seed ? copies(propsWithin(componentName, write.valueSpan!), { instance: '', field: [seed.resolved.binding.id, ...seed.resolved.path] }) : [];
		});
		const below = graph.componentEdges.flatMap((edge) => {
			if (edge.parentComponentName !== componentName) return [];
			const child = edge.importSource
				? (importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource])?.propCopies ?? [])
				: copiesOf(edge.childComponentName, within);
			const segment = child.length > 0 ? componentEdgeInstanceSegment(edge, graph.componentEdges) : '';
			return child.flatMap(({ prop, instance, field }) =>
				edge.props.flatMap((handed) => {
					const from = (props: ReadonlyArray<string | undefined>) => copies(props, { instance: segment + instance, field });
					if (handed.kind === 'spread') {
						if (prop === undefined || handed.excludeNames.includes(prop)) return [];
						// All the component's own props, or the rest of them, arrive under their own names.
						return from(propsBehind(handed.graphNodeId, handed.path).map((source) => source ?? prop));
					}
					if (prop !== undefined && handed.name !== prop) return [];
					if (handed.kind === 'graph-reference') return from(propsBehind(handed.graphNodeId, handed.path));
					return handed.kind === 'opaque' && handed.sourceSpan ? from(propsWithin(componentName, handed.sourceSpan)) : [];
				}),
			);
		});
		return [...new Map([...own, ...below].map((copy) => [JSON.stringify(copy), copy])).values()];
	};
	const known = new Map<string, ReadonlyArray<PropCopy>>();
	return (componentName) => {
		if (!known.has(componentName)) known.set(componentName, copiesOf(componentName, new Set()));
		return known.get(componentName)!;
	};
}

const copies = (props: ReadonlyArray<string | undefined>, to: Omit<PropCopy, 'prop'>): ReadonlyArray<PropCopy> =>
	props.map((prop) => ({ ...(prop !== undefined && { prop }), ...to }));
