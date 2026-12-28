type ListContext = { readonly event?: { readonly type?: string }; readonly element?: object };

/** The lists a failure ended, by the event that ran them. */
const ended = new WeakMap<object, (readonly [element: unknown, list: string])[]>();

/** One handler of `onClick={[a, b]}`: it does not run once an earlier one of the same list has failed, whoever takes the error. */
export function marklessInList<Result>(
	context: ListContext,
	list: string,
	run: () => Result,
): Result | Promise<Awaited<Result>> | undefined {
	const { event, element } = context;
	// `visible` comes once per element, and hands each handler an event object of its own.
	const key = (event?.type === 'visible' ? element : event) ?? context;
	if (ended.get(key)?.some(([at, id]) => at === element && id === list)) return;
	const result = run();
	if (typeof (result as PromiseLike<unknown> | undefined)?.then !== 'function') return result;
	return Promise.resolve(result).catch((error: unknown) => {
		ended.set(key, [...(ended.get(key) ?? []), [element, list]]);
		throw error;
	});
}
