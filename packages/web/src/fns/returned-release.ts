// A promise the handler's own code returns is the author's work, as at an authored await: the page's next event need not wait for it.
export function marklessReleaseReturned<T>(
	context: { readonly releaseQueue?: () => void } | undefined,
	value: T,
): T {
	if (typeof (value as { readonly then?: unknown } | null)?.then === 'function')
		context?.releaseQueue?.();
	return value;
}
