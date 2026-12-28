import type { PrerenderDataDefinition, PrerenderDataSurface } from '../prerender/evaluator.ts';
import type { SsrDataResidue } from '../ssr-data/renderer.ts';
import { childSurfaceOf, placedChildOf, type PlacedChild } from '../prerender/children-projection.ts';
import {
	MARKLESS_WIDGET_INSTANCE_KEY,
	marklessWidgetInstanceKey,
} from '../prerender/shared-seed-slot.ts';

/**
 * The seed-map key prefix under which a widget's seed phase files one entry per
 * element() handle some part of this instance binds, restating
 * MARKLESS_ELEMENT_BOUND_KEY_PREFIX in @markless/compiler so the browser never
 * imports the compiler. A handle with no entry has no element in this widget, so
 * an IDREF naming it writes no attribute at all rather than an id naming nothing.
 */
export const MARKLESS_ELEMENT_BOUND_KEY_PREFIX = 'markless:element-bound|';

/**
 * The full roster key, restating `elementBoundKeySource` in @markless/compiler:
 * the prefix, the widget-instance token, then the handle.
 *
 * The token is what makes the entry per instance. An enclosing widget's seed
 * walk descends THROUGH a nested family's root and files that family's handles
 * onto its own map, which every nested instance inherits; carrying the filing
 * instance's token, such an entry answers only for the widget that filed it.
 */
export function marklessElementBoundKey(instanceToken: unknown, handle: string): string {
	return `${MARKLESS_ELEMENT_BOUND_KEY_PREFIX}${instanceToken}|${handle}`;
}

/**
 * Which rendered widget a handle belongs to, asked of its own family exactly as
 * the compiled reader asks it: a handle's graph node id is
 * `<definitionId>/element:<name>`, and the definition id carries a module path,
 * so the family is everything up to the LAST slash.
 */
export function widgetInstanceTokenOf(seeds: ReadonlyMap<string, unknown>, handle: string): unknown {
	const family = handle.slice(0, handle.lastIndexOf('/'));
	return seeds.get(marklessWidgetInstanceKey(family)) ?? seeds.get(MARKLESS_WIDGET_INSTANCE_KEY);
}

/**
 * Every shared() element() handle a rendered instance of a placed child binds:
 * what its own module published, plus what the children it places bind, since
 * rendering it renders them. The CSR twin of the compiled
 * `marklessElementHandles` marker, which splices imported children the same way.
 */
export function boundElementHandlesOf(
	surface: PrerenderDataSurface,
	componentName: string,
	seen: Set<PrerenderDataDefinition> = new Set(),
	importSource?: string,
): string[] {
	const own = childSurfaceOf(surface, importSource);
	const definition = own?.components[componentName];
	if (!own || !definition || seen.has(definition)) return [];
	seen.add(definition);
	return [
		...new Set([
			...(definition.boundElementHandles ?? []),
			...(definition.edges ?? []).flatMap((edge) =>
				boundElementHandlesOf(own, edge.childComponentName, seen, edge.importSource),
			),
		]),
	];
}

/**
 * Every component edge a widget root's projection can reach, by any route: its
 * own child slots and the ones a branch arm, repeat row, or async arm holds.
 *
 * Deliberately wider than the seed walk. This one only reads which element()
 * handles a part could bind: hearing about a part that turns out not to render
 * leaves the IDREF present, exactly as it is today, while hearing about none
 * would drop a real relationship. The compiler's
 * `projectedHandleEdgeIdsUnder` walks the same shape for the server render.
 */
export function projectionHandleChildren(
	surface: PrerenderDataSurface,
	definition: PrerenderDataDefinition,
	projectionChunkId: string,
): PlacedChild[] {
	const chunks = surface.renderData.chunks.filter(
		(chunk) => chunk.componentName === definition.name,
	);
	const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
	const edges = definition.edges ?? [];
	const placed: PlacedChild[] = [];
	const walked = new Set<string>();
	const walk = (chunkId: string) => {
		if (walked.has(chunkId)) return;
		walked.add(chunkId);
		for (const slot of byId.get(chunkId)?.slots ?? []) {
			if (slot.kind === 'branch') {
				for (const armChunkId of slot.armTemplateIds) walk(armChunkId);
				continue;
			}
			if (slot.kind === 'repeat') {
				walk(slot.rowTemplateId);
				if (slot.emptyTemplateId) walk(slot.emptyTemplateId);
				continue;
			}
			if (slot.kind === 'async') {
				for (const armChunkId of Object.values(slot.armTemplateIds))
					if (typeof armChunkId === 'string') walk(armChunkId);
				continue;
			}
			if (slot.kind !== 'child-component') continue;
			const edge = edges.find((candidate) => candidate.id === slot.componentEdgeId);
			if (edge) placed.push(placedChildOf(surface, edge));
			if (slot.projectionChunkId) walk(slot.projectionChunkId);
		}
	};
	walk(projectionChunkId);
	return placed;
}

/**
 * The widget instance's element()-handle roster, filed onto the seed map the
 * parts read. It runs where the seed phase runs - before any part renders - so
 * an IDREF written on the FIRST part can still be told whether the element it
 * names will exist. The server render files the same entries from the compiled
 * seed pass.
 */
export function fileBoundElementHandles(
	seeded: ReadonlyMap<string, unknown> | undefined,
	inherited: ReadonlyMap<string, unknown> | undefined,
	surface: PrerenderDataSurface,
	definition: PrerenderDataDefinition,
	slot: { readonly componentEdgeId: string; readonly projectionChunkId?: string },
): ReadonlyMap<string, unknown> | undefined {
	const rootEdge = (definition.edges ?? []).find(
		(candidate) => candidate.id === slot.componentEdgeId,
	);
	const handles = [
		...(rootEdge ? [placedChildOf(surface, rootEdge)] : []),
		// A childless widget root still binds the handles of its own template.
		...(slot.projectionChunkId
			? projectionHandleChildren(surface, definition, slot.projectionChunkId)
			: []),
	].flatMap(({ componentName, importSource }) =>
		boundElementHandlesOf(surface, componentName, undefined, importSource),
	);
	if (handles.length === 0) return seeded;
	const filed = new Map(seeded ?? inherited ?? []);
	// The first word on a handle stays, so an id its author gave it is not lost to a part that files it again.
	for (const handle of handles) {
		const key = marklessElementBoundKey(widgetInstanceTokenOf(filed, handle), handle);
		if (!filed.has(key)) filed.set(key, true);
	}
	return filed;
}

/** Every shared() handle an attribute of a component, or of one it places, names. */
export function namedElementHandlesOf(
	surface: PrerenderDataSurface,
	componentName: string,
	seen: Set<PrerenderDataDefinition> = new Set(),
	importSource?: string,
): string[] {
	const own = childSurfaceOf(surface, importSource);
	const definition = own?.components[componentName];
	if (!own || !definition || seen.has(definition)) return [];
	seen.add(definition);
	const named: string[] = [];
	const note = (residue: SsrDataResidue) => {
		if (residue.kind === 'element-handle-id') named.push(residue.handleGraphNodeId);
		if (residue.kind === 'element-handle-id-list') named.push(...residue.handleGraphNodeIds);
	};
	for (const chunk of own.renderData.chunks) {
		if (chunk.componentName !== definition.name) continue;
		for (const slot of chunk.slots) {
			if (slot.kind === 'attribute') note(slot.residue);
			if (slot.kind === 'dynamic-host') for (const attribute of slot.attributeSlots) note(attribute.residue);
		}
	}
	return [
		...named.filter((handle) => handle.startsWith('shared:')),
		...(definition.edges ?? []).flatMap((edge) =>
			namedElementHandlesOf(own, edge.childComponentName, seen, edge.importSource),
		),
	];
}
