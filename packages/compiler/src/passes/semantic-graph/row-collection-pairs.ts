import type { SemanticComponentEdge, SemanticGraphArtifact, SemanticGraphBinding } from '../../artifacts.ts';
import { asyncKeyInputs } from '../paired-async-values.ts';

/**
 * A list row reads its collection together with what its row components are handed (03-state-graph
 * "Values shown together never mix"). When a sync collection reads an input of an async value those
 * rows are handed, the collection also depends on that value, so while it refreshes the rows on screen
 * stay the ones its shown answer belongs to.
 */
export function pairRowCollectionsWithRowValues(
	graph: Omit<SemanticGraphArtifact, 'graphBindings' | 'componentEdges'> & {
		graphBindings: SemanticGraphBinding[];
		componentEdges: SemanticComponentEdge[];
	},
): void {
	pairCollections(graph);
	routeRowAsyncProps(graph);
}

function pairCollections(
	graph: Omit<SemanticGraphArtifact, 'graphBindings'> & { graphBindings: SemanticGraphBinding[] },
): void {
	const bindings = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const keyInputsOf = asyncKeyInputs(bindings);
	const added = new Map<string, SemanticGraphBinding[]>();
	const inputsOf = (id: string) => [
		...(bindings.get(id)?.dependencies ?? []).map((dependency) => dependency.graphNodeId),
		...(added.get(id) ?? []).map((value) => value.id),
	];
	const reads = (from: string, target: string, seen = new Set<string>()): boolean =>
		inputsOf(from).some((id) => id === target || (!seen.has(id) && !!seen.add(id) && reads(id, target, seen)));
	for (const repeat of graph.keyedRepeats) {
		const collection = repeat.collectionGraphNodeId && bindings.get(repeat.collectionGraphNodeId);
		if (!collection || collection.kind !== 'computed' || collection.async) continue;
		const collectionInputs = keyInputsOf(collection.id);
		for (const edge of graph.componentEdges) {
			if (!edge.keyedRepeatScopeIds.includes(repeat.id)) continue;
			for (const prop of edge.props) {
				const value = prop.kind === 'graph-reference' && prop.graphNodeId ? bindings.get(prop.graphNodeId) : undefined;
				if (!value?.async || (collection.dependencies ?? []).some((read) => read.graphNodeId === value.id)) continue;
				if (![...keyInputsOf(value.id)].some((input) => collectionInputs.has(input))) continue;
				// A value fetched from the collection itself would close a cycle.
				if (reads(value.id, collection.id)) continue;
				const values = added.get(collection.id) ?? [];
				if (!values.includes(value)) added.set(collection.id, [...values, value]);
			}
		}
	}
	if (added.size === 0) return;
	graph.graphBindings = graph.graphBindings.map((binding) => {
		const values = added.get(binding.id);
		if (!values) return binding;
		return {
			...binding,
			dependencies: [
				...(binding.dependencies ?? []),
				...values.map((value) => ({
					source: value.name,
					graphNodeId: value.id,
					path: [],
					local: { name: value.name, members: [] },
				})),
			],
		};
	});
}

const ROW_PROP_GRAPH_NODE_PREFIX = 'computed:rowProp:';

/** A row component handed an async value reads it through a sync computed, whose value is the answer: a row built in the browser hands its props by graph read. */
function routeRowAsyncProps(
	graph: Omit<SemanticGraphArtifact, 'graphBindings' | 'componentEdges'> & {
		graphBindings: SemanticGraphBinding[];
		componentEdges: SemanticComponentEdge[];
	},
): void {
	const bindings = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const minted = new Map<string, string>();
	const names = new Set(graph.graphBindings.map((binding) => binding.name));
	graph.componentEdges = graph.componentEdges.map((edge) => {
		if (edge.keyedRepeatScopeIds.length === 0) return edge;
		let changed = false;
		const props = edge.props.map((prop) => {
			const value = prop.kind === 'graph-reference' && prop.graphNodeId ? bindings.get(prop.graphNodeId) : undefined;
			if (!value?.async) return prop;
			// One route per reading component: each component's records carry the nodes it reads.
			const owner = edge.parentComponentName;
			let graphNodeId = minted.get(`${owner}\u0000${value.id}`);
			if (!graphNodeId) {
				graphNodeId = `${ROW_PROP_GRAPH_NODE_PREFIX}${owner}.${value.id.slice(value.id.indexOf(':') + 1)}`;
				minted.set(`${owner}\u0000${value.id}`, graphNodeId);
				let name = `marklessRowProp${minted.size}`;
				while (names.has(name)) name = `_${name}`;
				names.add(name);
				graph.graphBindings.push({
					id: graphNodeId,
					name,
					kind: 'computed',
					writable: false,
					async: false,
					asyncCapable: true,
					functionSource: `() => ${value.name}`,
					dependencies: [{ source: value.name, graphNodeId: value.id, path: [], local: { name: value.name, members: [] } }],
					componentName: owner,
				});
			}
			changed = true;
			return { ...prop, graphNodeId };
		});
		return changed ? { ...edge, props } : edge;
	});
}
