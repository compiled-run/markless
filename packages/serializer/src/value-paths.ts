import { isPlainObject } from './value.ts';
import { setDataField } from './value-own-field.ts';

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
		return { ...snapshot, value: valueAlongPaths(snapshot.value, read[1]) };
	if (snapshot.status !== 'rejected' || read[2] === 1) return snapshot;
	return {
		...snapshot,
		error: snapshot.error instanceof Error ? { $type: 'error', name: snapshot.error.name } : undefined,
	};
}

/** A path segment that reaches every item of an array, as a `@for` row does. */
export const PROTOCOL_EVERY_ITEM = '[]';

/**
 * The value with only what `paths` reach kept, so the page ships the fields
 * browser code reads and not the whole value. An empty path keeps it whole; an
 * array read only for its length keeps its length; `PROTOCOL_EVERY_ITEM` keeps
 * every item along the rest of its path; any other built-in (a Map's `size`, a
 * Date) is kept whole, since its fields are not own data.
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
		const every = rests.get(PROTOCOL_EVERY_ITEM);
		if (every)
			return value.map((item, index) =>
				valueAlongPaths(item, [...every, ...(rests.get(String(index)) ?? [])]),
			);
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
