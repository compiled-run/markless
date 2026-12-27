import type { ModuleGraphInterfaceArtifact, SemanticGraphArtifact, SemanticMarkupSlot } from '../../artifacts.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import { componentsRenderingAny } from './idle-records.ts';
import { slotChunkIds } from './slot-chunks.ts';

export type ClosedRowListFacts = {
	/** Components with a `@for` inside an `@if` of theirs, or that render a component with one. */
	readonly components: ReadonlySet<string>;
	/** Components that show the children they are handed in the rows of a list. */
	readonly childrenInRows: ReadonlySet<string>;
	/** Whether such a component is drawn for a list row. */
	readonly inRow: boolean;
};

type ChildSlot = Extract<SemanticMarkupSlot, { readonly kind: 'child-component' }>;

/** Which rows can start with an `@if` closed around a list, whose element is then not on the page. */
export function closedRowListFacts(
	graph: Pick<SemanticGraphArtifact, 'componentEdges' | 'markup'>,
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
	const childrenInRows = new Set<string>();
	const rowsShow = (slot: ChildSlot) => imported(slot.componentEdgeId)?.childrenInRows ?? childrenInRows.has(slot.childComponentName);
	const showsChildren = (ids: ReadonlyArray<string>) => slotsWithin(ids).some((slot) => slot.kind === 'text' && slot.raw === true);
	// Handing children on to a component found later counts too, so this repeats until nothing is added.
	for (let known = -1; known < childrenInRows.size; ) {
		known = childrenInRows.size;
		for (const chunk of graph.markup.chunks)
			if (
				chunk.slots.some(
					(slot) =>
						(slot.kind === 'repeat' && showsChildren([slot.rowTemplateId])) ||
						(slot.kind === 'child-component' && !!slot.projectionChunkId && rowsShow(slot) && showsChildren([slot.projectionChunkId])),
				)
			)
				childrenInRows.add(chunk.componentName);
	}
	const handedToRows = new Set(
		graph.markup.chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) => {
				if (slot.kind !== 'child-component' || !slot.projectionChunkId) return [];
				if (!rowsShow(slot)) return [];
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
	return { components, childrenInRows, inRow };
}
