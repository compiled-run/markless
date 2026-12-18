/** The key an async value runs with, from its dependency values in record order; the server stamps a served answer with the same. */
export function keyOf(values: ReadonlyArray<unknown>): unknown {
	const [only] = values;
	// An object changed in place keeps its identity, so it is never the same key twice.
	return values.length > 1 || Object(only) === only ? values : only;
}
