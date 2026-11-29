import type { SemanticGraphArtifact, SemanticGraphBinding } from '../../artifacts.ts';
import { asyncKeyInputs } from '../paired-async-values.ts';

/**
 * A list row reads its collection together with what its row components are handed (03-state-graph
 * "Values shown together never mix"). When a sync collection reads an input of an async value those
 * rows are handed, the collection also depends on that value, so while it refreshes the rows on screen
 * stay the ones its shown answer belongs to.
 */
export function pairRowCollectionsWithRowValues(
	graph: Omit<SemanticGraphArtifact, 'graphBindings'> & { graphBindings: SemanticGraphBinding[] },
): void {
	const bindings = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const keyInputsOf = asyncKeyInputs(bindings);
	const added = new Map<string, SemanticGraphBinding[]>();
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
