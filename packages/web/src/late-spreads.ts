import type { ProtocolLateSpreads } from '@markless/serializer';
import { marklessInstanceSegments } from './fns/instance-scope.ts';

type Hosts = ReadonlyMap<string, unknown>;
type Late = { -readonly [Kind in keyof ProtocolLateSpreads]: Array<ProtocolLateSpreads[Kind][number]> };

/** What callers stated for elements that a block or a list row draws later, kept until one of those elements appears. */
export type LateSpreads = Map<string, readonly [keyof Late, Late[keyof Late][number]]>;

export function keepLateSpreads(kept: LateSpreads, late: ProtocolLateSpreads | undefined): void {
	// A row drawn again states the same again.
	for (const kind of late ? (['events', 'domUpdates', 'elementHandles'] as const) : [])
		for (const record of late![kind]) kept.set(kind + JSON.stringify(record), [kind, record]);
}

/** The kept records for the elements that just appeared, without those they already came with. */
export function lateSpreadsOf(kept: LateSpreads, hosts: Hosts, arrived: ProtocolLateSpreads): Late {
	const found: Late = { events: [], domUpdates: [], elementHandles: [] };
	for (const hostNodeId of hosts.keys())
		for (const [kind, record] of kept.values()) {
			if (!standsAt(hostNodeId, record.hostNodeId)) continue;
			const here = { ...record, hostNodeId } as never;
			if (!arrived[kind].some((own) => own.hostNodeId === hostNodeId && sameWork(own, here))) (found[kind] as unknown[]).push(here);
		}
	return found;
}

type Work = { readonly symbolIds?: ReadonlyArray<string>; readonly symbolId?: string; readonly handleId?: string };

function sameWork(own: Work, late: Work): boolean {
	return late.symbolIds
		? late.symbolIds.every((id) => own.symbolIds?.includes(id))
		: own.symbolId === late.symbolId && own.handleId === late.handleId;
}

// The caller names the element by the components it passes through; one drawn in a list row has that row in its name too.
function standsAt(live: string, stated: string): boolean {
	if (live === stated) return true;
	const wanted = marklessInstanceSegments(stated),
		host = (id: string) => id.slice(id.lastIndexOf(':') + 1);
	let at = 0;
	for (const segment of marklessInstanceSegments(live))
		if (segment === wanted[at]) at++;
		else if (!segment.startsWith('r:')) return false;
	return at === wanted.length && host(live) === host(stated);
}
