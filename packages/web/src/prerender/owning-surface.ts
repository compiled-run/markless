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

/** The surface whose own components hold `componentName`, and the prefixes the page reaches it under. */
export function marklessOwningSurface(
	surface: PrerenderDataSurface,
	componentName: string,
	ownerHostNodeId?: string,
): OwningSurfaceReach | undefined {
	const seen = new Set<PrerenderDataSurface>();
	// An owner in a list's row has the row's key in its host id, which no prefix spells.
	const ownerHost = ownerHostNodeId?.replace(/r:[^:]*:/g, '');
	let owner: OwningSurfaceReach | undefined;
	// Breadth-first, growing as it is walked: the shortest composition path is the one the page rendered.
	const reaches: OwningSurfaceReach[] = [{ surface, hostPrefix: '', symbolPrefix: '' }];
	for (const reach of reaches) {
		const { surface, hostPrefix, symbolPrefix } = reach;
		const component = surface.components[componentName];
		// Modules can share the name and islands the surface; the host the owner rendered tells them apart, or else the first owns it.
		if (
			component &&
			(!owner ||
				(ownerHost?.startsWith(hostPrefix) &&
					component.hostNodeIds?.some((hostNodeId) => ownerHost.endsWith(hostNodeId))))
		)
			owner = reach;
		if (seen.has(surface)) continue;
		seen.add(surface);
		for (const definition of Object.values(surface.components))
			for (const edge of definition.edges ?? []) {
				const imported = surface.imports[edge.importSource!];
				if (imported)
					reaches.push({
						surface: imported,
						hostPrefix: hostPrefix + edge.hostPrefix,
						symbolPrefix: symbolPrefix + edge.symbolPrefix,
						edge,
						edgePrefix: symbolPrefix,
					});
			}
	}
	return owner;
}
