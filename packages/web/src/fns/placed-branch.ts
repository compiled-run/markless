import type { RuntimeGraph } from '@markless/runtime';
import type { ComposedBranchGraph } from '../resume-branches.ts';
import type { ResumeArmRecordSet } from '../resume-types.ts';
import { marklessInstancePath, marklessInstanceSegments, type MarklessScopedGraph } from './instance-scope.ts';

/**
 * What the flip of an `@if` a prop decides rendered, spelled for the instance it is on. Each `@if` nested in it reads
 * the caller's props where the flip does, and a handler calling a callback the arm passes on goes by its instance path:
 * a bound id names only this module's binding, which cannot call a callback the caller wrote.
 */
export function marklessPlacedBranchArm<T extends { readonly armRecords?: ResumeArmRecordSet }>(
	rendered: T,
	graph: RuntimeGraph,
	forwarded: Readonly<Record<string, readonly [prefix: string, symbolId: string]>>,
): T {
	if (!rendered.armRecords) return rendered;
	const { composedGraphProps, marklessInstancePath: composedInstancePath } = graph as ComposedBranchGraph &
		MarklessScopedGraph;
	const { branches, events } = rendered.armRecords;
	return {
		...rendered,
		armRecords: {
			...rendered.armRecords,
			events: events.map((event) => ({
				...event,
				symbolIds: event.symbolIds.map((id) =>
					forwarded[id]
						? rowedPath(forwarded[id][0], marklessInstancePath(event.hostNodeId)) + forwarded[id][1]
						: id,
				),
			})),
			...(branches && {
				branches: branches.map((branch) =>
					!composedGraphProps?.length || marklessInstancePath(branch.id)
						? branch
						: { ...branch, composedGraphProps, composedInstancePath },
				),
			}),
		},
	};
}

// A host path spells an edge and the slot it projects into as one segment; its rows come before both.
function rowedPath(path: string, host: string): string {
	if (!host.includes('r:')) return path;
	const segments = marklessInstanceSegments(path);
	let rowed = '';
	for (const segment of marklessInstanceSegments(host)) {
		if (segment.startsWith('r:')) rowed += segment;
		else
			do rowed += segments.shift() ?? '';
			while (segments[0]?.startsWith('p'));
	}
	return segments.length ? path : rowed;
}
