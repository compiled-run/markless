import { PROTOCOL_EVERY_ITEM, valueAlongPaths, type ServedValueRead } from '@markless/serializer';

type Snapshot = { readonly status: string; readonly value?: unknown; readonly error?: unknown };
type SnapshotEntry = { readonly graphNodeId: string; readonly snapshot: Snapshot };

// All of the narrowing is here: the serializer and `ssr.ts` are in chunks every page loads, this file is not.

/** Each settled value with only what this page's code reads of it. */
export function marklessSsrServedSnapshots<Entry extends SnapshotEntry>(
	snapshots: ReadonlyArray<Entry>,
	reads: ReadonlyArray<ServedValueRead>,
): Entry[] {
	const readOf = new Map(reads.map((read) => [read[0], read]));
	return snapshots.map((entry) => {
		const read = readOf.get(entry.graphNodeId);
		return read ? { ...entry, snapshot: snapshotAlongReads(entry.snapshot, read) } : entry;
	});
}

/** A settled snapshot with only what code reads kept: the value along its paths, and an error's message only where it is shown. */
function snapshotAlongReads(snapshot: Snapshot, [, paths, errorRead]: ServedValueRead): Snapshot {
	if (snapshot.status === 'fulfilled')
		return { ...snapshot, value: valueAlongReads(snapshot.value, paths) };
	if (snapshot.status !== 'rejected' || errorRead === 1) return snapshot;
	return {
		...snapshot,
		error:
			snapshot.error instanceof Error
				? { $type: 'error', name: snapshot.error.name }
				: undefined,
	};
}

/** `valueAlongPaths` for paths that may also hold `PROTOCOL_EVERY_ITEM`; what is no array is read whole there. */
export function valueAlongReads(
	value: unknown,
	paths: ReadonlyArray<ReadonlyArray<string>>,
): unknown {
	const throughItems = paths.filter((path) => path.includes(PROTOCOL_EVERY_ITEM));
	if (throughItems.length === 0) return valueAlongPaths(value, paths);
	const under = (key: string | undefined) =>
		paths.flatMap((path) => (path[0] === key && path.length > 0 ? [path.slice(1)] : []));
	if (Array.isArray(value) && paths.every((path) => path.length > 0)) {
		const every = under(PROTOCOL_EVERY_ITEM);
		const single = paths.some(([key]) => key !== PROTOCOL_EVERY_ITEM && key !== 'length');
		if (every.length > 0)
			return value.map((item, index) =>
				valueAlongReads(item, single ? [...every, ...under(String(index))] : every),
			);
	}
	// Each first key of those paths is whole in this copy, then replaced by what is read of it.
	const kept = valueAlongPaths(
		value,
		paths.map((path) => (path.includes(PROTOCOL_EVERY_ITEM) ? path.slice(0, 1) : path)),
	);
	if (kept === value || typeof kept !== 'object' || kept === null) return kept;
	for (const key of new Set(throughItems.map(([first]) => first)))
		if (key !== undefined && Object.hasOwn(kept, key))
			Reflect.set(kept, key, valueAlongReads(Reflect.get(kept, key), under(key)));
	return kept;
}
