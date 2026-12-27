import { isPlainObject } from './value.ts';
import { setDataField } from './own-field.ts';

/**
 * What code can read of one async value a component settles: `paths` into its value (an empty
 * path reads it whole) and whether a `@catch` can show its error. The build decides both.
 */
export type ServedValueRead = readonly [
	graphNodeId: string,
	paths: ReadonlyArray<ReadonlyArray<string>>,
	errorRead: 0 | 1,
];

/** A settled snapshot with only what code reads kept: the value along its paths, and an error's message only where it is shown. */
export function snapshotAlongReads<
	S extends { readonly status: string; readonly value?: unknown; readonly error?: unknown },
>(snapshot: S, read: ServedValueRead): S {
	if (snapshot.status === 'fulfilled')
		return { ...snapshot, value: valueAlongReads(snapshot.value, read[1]) };
	if (snapshot.status !== 'rejected' || read[2] === 1) return snapshot;
	return {
		...snapshot,
		error:
			snapshot.error instanceof Error
				? { $type: 'error', name: snapshot.error.name }
				: undefined,
	};
}

/** A path segment that reaches every item of an array, as a `@for` row does. */
export const PROTOCOL_EVERY_ITEM = '[]';

/**
 * `valueAlongPaths` for paths that may also hold `PROTOCOL_EVERY_ITEM`; what is no array is read whole there.
 * Apart from it, since the browser loads that one and only the server needs this.
 */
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

/**
 * The value with only what `paths` reach kept, so the page ships the fields
 * browser code reads and not the whole value. An empty path keeps it whole; an
 * array read only for its length keeps its length; any other built-in (a Map's
 * `size`, a Date) is kept whole, since its fields are not own data.
 */
export function valueAlongPaths(
	value: unknown,
	paths: ReadonlyArray<ReadonlyArray<string>>,
): unknown {
	if (value === null || typeof value !== 'object' || paths.some((path) => path.length === 0))
		return value;
	const rests = new Map<string, Array<ReadonlyArray<string>>>();
	for (const [key, ...rest] of paths) {
		if (key === undefined) continue;
		const known = rests.get(key) ?? [];
		known.push(rest);
		rests.set(key, known);
	}
	if (Array.isArray(value)) {
		const indices = [...rests.keys()]
			.map(Number)
			.filter((index) => Number.isInteger(index) && index >= 0 && index < value.length);
		const length = rests.has('length')
			? value.length
			: indices.length > 0
				? Math.max(...indices) + 1
				: 0;
		const kept: unknown[] = Array.from({ length }, () => null);
		for (const index of indices)
			kept[index] = valueAlongPaths(value[index], rests.get(String(index)) ?? []);
		return kept;
	}
	if (!isPlainObject(value)) return value;
	const kept: Record<string, unknown> = {};
	for (const [key, rest] of rests)
		if (Object.hasOwn(value, key))
			setDataField(kept, key, valueAlongPaths((value as Record<string, unknown>)[key], rest));
	return kept;
}
