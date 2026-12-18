import type { RuntimeGraphAsyncSnapshot } from './graph.ts';

/** The most recent fulfilled value and the key it was fetched for, carried through re-runs and failures. */
export function lastGood(
	snapshot: RuntimeGraphAsyncSnapshot | null | undefined,
): { readonly value: unknown; readonly valueKey: unknown } | undefined {
	if (snapshot?.status === 'fulfilled') return { value: snapshot.value, valueKey: snapshot.key };
	if (snapshot && snapshot.status !== 'idle' && 'valueKey' in snapshot)
		return { value: snapshot.value, valueKey: snapshot.valueKey };
}

/** The key an async value runs with, from its dependency values in record order; the server stamps a served answer with the same. */
export function keyOf(values: ReadonlyArray<unknown>): unknown {
	const [only] = values;
	// An object changed in place keeps its identity, so it is never the same key twice.
	return values.length > 1 || Object(only) === only ? values : only;
}

export function keysEqual(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) return true;
	if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
	return left.every((value, index) => Object.is(value, right[index]));
}
