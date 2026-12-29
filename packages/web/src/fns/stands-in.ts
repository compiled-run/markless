import type { RuntimeGraph } from '@markless/runtime';
import { childSurfaceOf, renderedWidgetRootsOf } from '../prerender/children-projection.ts';
import { onPage, pageGraphOf, type PrerenderDataDefinition, type PrerenderDataSurface, type PrerenderRead } from '../prerender/evaluator.ts';
import type { RepeatRowComponentInput } from '../prerender/row-component-render.ts';
import { MARKLESS_WIDGET_INSTANCE_KEY, marklessWidgetInstanceKey } from '../prerender/shared-seed-slot.ts';
import type { SsrDataResidue } from '../ssr-data/renderer.ts';
import { fileBoundElementHandles, marklessElementBoundKey } from './element-handle-roster.ts';
import { marklessEnclosingWidgetRoots, marklessGraphWidgetRegistry, marklessInstanceSegments } from './instance-scope.ts';
import { edgesIn, projectedEdges, projectionChunkOf, sharedDefinitionIdOf } from './shared-seed.ts';

type DrawnAlone = {
	readonly surface: PrerenderDataSurface;
	readonly componentName: string;
	/** The chunk drawn, when it is not the component's own root. */
	readonly chunkId?: string;
	/** Where the drawn content stands: its instance path, and the same place as host ids spell it. */
	readonly path: string;
	readonly hostPath: string;
	/** The live widgets around it by definition id, or the live graph to ask. */
	readonly roots: ReadonlyMap<string, string> | RuntimeGraph;
	readonly read: PrerenderRead;
	/** Answers a prop left as an authored expression, with the row in scope. */
	readonly readEdgeProp?: (prop: { readonly source?: string }) => unknown;
};

/** The token a root's own draw filed: the host spelling of the component that placed it, then the root's path below that. */
function filedInstanceToken(rootPath: string, { path, hostPath }: DrawnAlone): string {
	const segments = marklessInstanceSegments(path);
	let placedBy = '',
		hosts = 0,
		at = '',
		passed = 0;
	for (const [index, segment] of segments.entries()) {
		at += segment;
		// A projected component's path runs through what it was written into, which is not a component above it.
		if (segments[index + 1]?.startsWith('p')) continue;
		passed++;
		if (at.length < rootPath.length && rootPath.startsWith(at)) [placedBy, hosts] = [at, passed];
	}
	return marklessInstanceSegments(hostPath).slice(0, hosts).join('') + rootPath.slice(placedBy.length);
}

/** The ids an author gave what is drawn, and what already stands around it, as the whole widget's draw would file them. */
function fileOwnIdsAround(
	{ surface, chunkId, read, readEdgeProp }: DrawnAlone,
	definition: PrerenderDataDefinition,
	around: ReadonlyArray<string>,
	seeds: Map<string, unknown>,
): void {
	if (!definition.fileOwnIds) return;
	const context = { surface, ...(readEdgeProp && { readEdgeProp }) };
	const families = [...seeds.keys()].flatMap((key) =>
		key.startsWith(MARKLESS_WIDGET_INSTANCE_KEY + '|') ? [key.slice(MARKLESS_WIDGET_INSTANCE_KEY.length + 1)] : [],
	);
	const drawn = chunkId ?? `template:${definition.name}`;
	definition.fileOwnIds(context, edgesIn(surface, definition, drawn, read, families, true), read, seeds);
	// Past the root of a family, a part belongs to another widget of it.
	const passed = new Set<string>();
	for (const componentEdgeId of around) {
		const edge = definition.edges!.find((candidate) => candidate.id === componentEdgeId)!;
		const standing = [edge, ...projectedEdges(surface, definition, componentEdgeId, read, true)].map((part) => ({
			...part,
			ownIds: (part.ownIds ?? []).filter(([handle]) => !passed.has(sharedDefinitionIdOf(handle))),
		}));
		definition.fileOwnIds(context, standing, read, seeds);
		for (const family of renderedWidgetRootsOf(surface, edge.childComponentName, undefined, edge.importSource))
			passed.add(family);
	}
}

function handedDown(place: DrawnAlone, seeds?: ReadonlyMap<string, unknown>): ReadonlyMap<string, unknown> | undefined {
	const { surface, componentName, chunkId } = place;
	const roots =
		place.roots instanceof Map
			? (place.roots as ReadonlyMap<string, string>)
			: marklessEnclosingWidgetRoots(place.path, marklessGraphWidgetRegistry(place.roots as RuntimeGraph));
	const filed = new Map(seeds ?? []);
	let deepest = '';
	for (const [definitionId, rootPath] of roots) {
		if (!rootPath) continue;
		const token = filedInstanceToken(rootPath, place);
		filed.set(marklessWidgetInstanceKey(definitionId), token);
		if (rootPath.length <= deepest.length) continue;
		deepest = rootPath;
		filed.set(MARKLESS_WIDGET_INSTANCE_KEY, token);
	}
	if (!deepest) return seeds;
	const definition = surface.components[componentName]!;
	const around = (chunkId && definition.rowSurroundings?.[chunkId]?.slice(1)) || [];
	fileOwnIdsAround(place, definition, around, filed);
	let rostered: ReadonlyMap<string, unknown> = filed;
	for (const componentEdgeId of around)
		rostered = fileBoundElementHandles(rostered, undefined, surface, definition, {
			componentEdgeId,
			projectionChunkId: projectionChunkOf(surface, definition, componentEdgeId),
		})!;
	// A root another file placed does not say here what it binds, so a part keeps the relation it names.
	const named = new Map(rostered);
	for (const handle of namedElementHandlesOf(surface, componentName)) {
		const definitionId = sharedDefinitionIdOf(handle),
			rootPath = roots.get(definitionId);
		if (!rootPath || (rootPath.length > place.path.length && rootPath.startsWith(place.path))) continue;
		const key = marklessElementBoundKey(named.get(marklessWidgetInstanceKey(definitionId)), handle);
		// An id its author gave it stays.
		if (!named.has(key)) named.set(key, true);
	}
	return named;
}

/**
 * What the widgets around content drawn by itself would have handed down. The build puts this on a component with a
 * block or a row that holds a part of a widget starting outside it, and nowhere else.
 */
export function armStandsIn(
	surface: PrerenderDataSurface,
	componentName: string,
	hostPath: string,
	graph: RuntimeGraph,
	seeds: ReadonlyMap<string, unknown> | undefined,
) {
	const path = onPage(graph, '');
	return path
		? handedDown({ surface, componentName, path, hostPath, roots: pageGraphOf(graph), read: (id, at) => graph.read(id, at) }, seeds)
		: undefined;
}

/** The same for a list row. */
export function rowStandsIn(
	{ surface, ownerComponentName, rowChunkId, componentEdgeId, symbolPrefix = '', enclosingWidgetRoots }: RepeatRowComponentInput,
	hostPrefix: string,
	rowSegment: string,
	read: PrerenderRead,
	readDecision: (source: string | undefined, context: undefined) => unknown,
) {
	// A row that is one component names its placement, which stands in the row's own chunk.
	const chunkId =
		rowChunkId ??
		surface.renderData.chunks.find((chunk) =>
			chunk.slots.some((slot) => slot.kind === 'child-component' && slot.componentEdgeId === componentEdgeId),
		)?.id;
	return enclosingWidgetRoots?.size
		? handedDown({
				surface,
				componentName: ownerComponentName,
				...(chunkId && { chunkId }),
				path: symbolPrefix + rowSegment,
				hostPath: hostPrefix + rowSegment,
				roots: enclosingWidgetRoots,
				read,
				readEdgeProp: (prop) => readDecision(prop.source, undefined),
			})
		: undefined;
}

/** Every shared() handle an attribute of a component, or of one it places, names. */
function namedElementHandlesOf(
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
