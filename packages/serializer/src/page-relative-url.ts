const BUILD_ORIGIN = Symbol.for('markless.buildOrigin');

/** Marks the URL of a page written at build time: the origin a visitor opens it at is known only in the browser. */
export function markPageRelativeUrl(url: URL): URL {
	return Object.defineProperty(url, BUILD_ORIGIN, { value: url.origin });
}

/** How a payload spells a URL: whole, or for one still at the build's origin from its path on, which the browser completes. */
export function payloadUrl(url: URL & { readonly [BUILD_ORIGIN]?: string }): string {
	// A path that starts with // would name another host.
	return url[BUILD_ORIGIN] === url.origin && !url.pathname.startsWith('//')
		? url.pathname + url.search + url.hash
		: url.href;
}

/** Reads a URL a payload spells: in the browser at the page's own address. A server, which only checks what it wrote, has none. */
export function urlFromPayload(value: string): URL {
	return new URL(value, globalThis.location?.href ?? 'http://page');
}
