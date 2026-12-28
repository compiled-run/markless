import type { LinkedBoundarySymbolsInput, RenderDataArtifact } from '../../artifacts.ts';
import { slotChunkIds } from '../semantic-graph/slot-chunks.ts';
import { importedEdgeComponent } from './component-target.ts';

type Slot = RenderDataArtifact['chunks'][number]['slots'][number];

/** Per chunk around an `@if`, the slots by index that its arms do not need drawn. */
export type OutsideArm = Readonly<Record<string, ReadonlyArray<number>>>;

/** What an `@if`'s own render can leave out of the component that holds it; undefined when nothing outside it runs. */
export function outsideArm(input: LinkedBoundarySymbolsInput, branchSiteId: string): OutsideArm | undefined {
	const { renderData, semanticGraph } = input.compiled;
	const chunks = new Map(renderData.chunks.map((chunk) => [chunk.id, chunk]));
	const holders = new Map(
		renderData.chunks.flatMap((chunk) => chunk.slots.flatMap((slot) => slotChunkIds(slot).map((id) => [id, chunk.id] as const))),
	);
	const isOwn = (slot: Slot) => slot.kind === 'branch' && slot.branchSiteId === branchSiteId;
	const holder = renderData.chunks.find((chunk) => chunk.slots.some(isOwn));
	if (!holder || rendersItself(semanticGraph.componentEdges, holder.componentName)) return undefined;
	const around = new Set<string>();
	for (let id: string | undefined = holder.id; id && !around.has(id); id = holders.get(id)) around.add(id);

	const within = function* (slot: Slot): Generator<Slot> {
		yield slot;
		for (const id of slotChunkIds(slot)) for (const inner of chunks.get(id)?.slots ?? []) yield* within(inner);
	};
	const own = input.compiled.moduleGraphInterface.render.components;
	// A part that asks its place among others is answered by drawing the others too.
	const counts = (slot: Slot) =>
		[...within(slot)].some((inner) => {
			if (inner.kind !== 'child-component') return false;
			const edge = semanticGraph.componentEdges.find((candidate) => candidate.id === inner.componentEdgeId);
			const component = edge?.importSource
				? importedEdgeComponent(edge, input.link.importedModuleInterfaces?.[edge.importSource])
				: own.find((candidate) => candidate.componentName === edge?.childComponentName);
			return !component || component.rosterDerivation === true;
		});
	const armCounts = holder.slots.some((slot) => isOwn(slot) && counts(slot));

	const outside = [...around].flatMap((id) => {
		const at = chunks.get(id)!.slots.flatMap((slot, index) => {
			const runs = [...within(slot)].some((inner) => inner.kind === 'child-component' || inner.kind === 'repeat');
			const holdsArm = isOwn(slot) || slotChunkIds(slot).some((inner) => around.has(inner));
			return runs && !holdsArm && !(armCounts && counts(slot)) ? [index] : [];
		});
		return at.length > 0 ? [[id, at] as const] : [];
	});
	return outside.length > 0 ? Object.fromEntries(outside) : undefined;
}

// Drawn inside its own arm, the component needs the whole of its markup there.
function rendersItself(
	edges: LinkedBoundarySymbolsInput['compiled']['semanticGraph']['componentEdges'],
	name: string,
): boolean {
	const seen = new Set<string>();
	const pending = [name];
	for (let at = pending.pop(); at !== undefined; at = pending.pop())
		for (const edge of edges)
			if (edge.parentComponentName === at && !edge.importSource && !seen.has(edge.childComponentName)) {
				seen.add(edge.childComponentName);
				pending.push(edge.childComponentName);
			}
	return seen.has(name);
}
