/** What a handler reads of a value its row works out (`onClick={() => pick(selected)}`), from the function that answers it. */
export function marklessRowValue(answer: unknown, path: ReadonlyArray<string>): unknown {
	if (typeof (answer as PromiseLike<unknown> | undefined)?.then === 'function')
		throw new Error('A value this handler reads from its list row could not load, so the handler stopped.');
	return path.reduce<unknown>((held, key) => (held == null ? held : Reflect.get(Object(held), key)), answer);
}
