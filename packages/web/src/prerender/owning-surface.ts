import type { PrerenderDataSurface } from './evaluator.ts';

// Lives here, not in evaluator.ts, so a browser row mint never loads the evaluator.
/** The surface whose components hold this edge's child: an imported child is never looked up by name on the page. */
export function childEdgeSurface(
	surface: PrerenderDataSurface,
	edge: { readonly importSource?: string },
): PrerenderDataSurface | undefined {
	return edge.importSource ? surface.imports[edge.importSource] : surface;
}

export type OwningSurfaceReach = {
	readonly surface: PrerenderDataSurface;
	readonly hostPrefix: string;
	readonly symbolPrefix: string;
	/** The edge that composed the owner, and the prefix its props are spelled under. */
	readonly edge?: NonNullable<PrerenderDataSurface['components'][string]['edges']>[number];
	readonly edgePrefix?: string;
};

// A surface is compiled data and never changes, while every minted row asks for its owner.
const surfaceReaches = new WeakMap<PrerenderDataSurface, ReadonlyArray<OwningSurfaceReach>>();

function reachesOf(surface: PrerenderDataSurface): ReadonlyArray<OwningSurfaceReach> {
	const held = surfaceReaches.get(surface);
	if (held) return held;
	const seen = new Set<PrerenderDataSurface>();
	// Breadth-first, growing as it is walked: the shortest composition path is the one the page rendered.
	const reaches: OwningSurfaceReach[] = [{ surface, hostPrefix: '', symbolPrefix: '' }];
	for (const reach of reaches) {
		if (seen.has(reach.surface)) continue;
		seen.add(reach.surface);
		for (const definition of Object.values(reach.surface.components))
			for (const edge of definition.edges ?? [])
				if (edge.importSource && reach.surface.imports[edge.importSource])
					reaches.push({
						surface: reach.surface.imports[edge.importSource]!,
						hostPrefix: reach.hostPrefix + edge.hostPrefix,
						symbolPrefix: reach.symbolPrefix + edge.symbolPrefix,
						edge,
						edgePrefix: reach.symbolPrefix,
					});
	}
	surfaceReaches.set(surface, reaches);
	return reaches;
}

/** The surface whose own components hold `componentName`, and the prefixes the page reaches it under. */
export function marklessOwningSurface(
	surface: PrerenderDataSurface,
	componentName: string,
	ownerHostNodeId?: string,
): OwningSurfaceReach | undefined {
	const owners = reachesOf(surface).filter((reach) => reach.surface.components[componentName]);
	// Modules can share the name and islands the surface; the host the owner rendered tells them apart.
	return (
		owners.findLast(
			(reach) =>
				ownerHostNodeId?.startsWith(reach.hostPrefix) &&
				reach.surface.components[componentName]!.hostNodeIds?.some((hostNodeId) =>
					ownerHostNodeId.endsWith(hostNodeId),
				),
		) ?? owners[0]
	);
}
