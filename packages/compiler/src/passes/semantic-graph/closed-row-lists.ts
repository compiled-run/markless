import type { ModuleGraphInterfaceArtifact, SemanticGraphArtifact } from '../../artifacts.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import { componentsRenderingAny } from './idle-records.ts';
import { slotChunkIds } from './slot-chunks.ts';

export type ClosedRowListFacts = {
	/** Components with a `@for` inside an `@if` of theirs, or that render a component with one. */
	readonly components: ReadonlySet<string>;
	/** Whether such a component is drawn for a list row. */
	readonly inRow: boolean;
};

/** Which rows can start with an `@if` closed around a list, whose element is then not on the page. */
export function closedRowListFacts(
	graph: Pick<SemanticGraphArtifact, 'componentEdges' | 'markup'>,
	rowComponents: ReadonlySet<string>,
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): ClosedRowListFacts {
	const chunks = new Map(graph.markup.chunks.map((chunk) => [chunk.id, chunk]));
	const slotsWithin = (ids: ReadonlyArray<string>) => {
		const seen = new Set(ids);
		for (const id of seen) for (const slot of chunks.get(id)?.slots ?? []) slotChunkIds(slot).forEach((held) => seen.add(held));
		return [...seen].flatMap((id) => chunks.get(id)?.slots ?? []);
	};
	const components = componentsRenderingAny(
		graph,
		graph.markup.chunks.flatMap((chunk) =>
			chunk.slots.some(
				(slot) => slot.kind === 'branch' && slotsWithin(slot.armTemplateIds).some((held) => held.kind === 'repeat'),
			)
				? [chunk.componentName]
				: [],
		),
		importedModuleInterfaces,
		(component) => component.closedLists === true,
	);
	const edges = new Map(graph.componentEdges.map((edge) => [edge.id, edge]));
	const imported = (id: string) => {
		const edge = edges.get(id);
		return edge?.importSource ? importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource]) : undefined;
	};
	// A component with a list may show the children it is handed in that list's rows.
	const handedToRows = new Set(
		graph.markup.chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) => {
				if (slot.kind !== 'child-component' || !slot.projectionChunkId) return [];
				if (!(imported(slot.componentEdgeId)?.rows ?? rowComponents.has(slot.childComponentName))) return [];
				return slotsWithin([slot.projectionChunkId]).flatMap((held) =>
					held.kind === 'child-component' ? [held.componentEdgeId] : [],
				);
			}),
		),
	);
	const inRow = graph.componentEdges.some(
		(edge) =>
			(edge.keyedRepeatScopeIds.length > 0 || handedToRows.has(edge.id)) &&
			(edge.importSource ? imported(edge.id)?.closedLists === true : components.has(edge.childComponentName)),
	);
	return { components, inRow };
}
