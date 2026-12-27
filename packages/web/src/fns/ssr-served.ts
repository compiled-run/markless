import { snapshotAlongReads, type ServedValueRead } from '@markless/serializer';

type SnapshotEntry<S> = { readonly graphNodeId: string; readonly snapshot: S };

// Only a component that settles an async value imports this, so a page without one ships none of it.
export function marklessSsrServedSnapshots<
	S extends { readonly status: string; readonly value?: unknown; readonly error?: unknown },
	E extends SnapshotEntry<S>,
>(snapshots: ReadonlyArray<E>, reads: ReadonlyArray<ServedValueRead>): E[] {
	const readOf = new Map(reads.map((read) => [read[0], read]));
	return snapshots.map((entry) => {
		const read = readOf.get(entry.graphNodeId);
		return read ? { ...entry, snapshot: snapshotAlongReads(entry.snapshot, read) } : entry;
	});
}
