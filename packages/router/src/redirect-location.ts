import { IN_PLACE_LOCATION_HEADER } from '@markless/web/fns/in-place-headers';

/**
 * A redirect to an http(s) address, answered with no body and its location in a header the asking page reads, with
 * every other header (cookies included), so the browser does not follow it. Undefined for any other answer.
 */
export function locationInHeader(
	answer: unknown,
	base: string | URL,
	statuses: ReadonlySet<number>,
): Response | undefined {
	// A Response, or an answer shaped like one (h3's redirect() returns its own HTTPResponse class).
	const shaped = answer as {
		readonly status?: unknown;
		readonly headers?: unknown;
		readonly body?: unknown;
	} | null;
	if (typeof shaped?.status !== 'number' || !(shaped.headers instanceof Headers)) return undefined;
	if (!statuses.has(shaped.status)) return undefined;
	const location = shaped.headers.get('location');
	if (location === null) return undefined;
	let landed: URL;
	try {
		landed = new URL(location, base);
	} catch {
		return undefined;
	}
	if (landed.protocol !== 'http:' && landed.protocol !== 'https:') return undefined;
	if (shaped.body instanceof ReadableStream) void shaped.body.cancel().catch(() => {});
	const headers = new Headers(shaped.headers);
	for (const name of ['location', 'content-length', 'content-encoding']) headers.delete(name);
	headers.set(IN_PLACE_LOCATION_HEADER, location);
	headers.set('cache-control', 'no-store');
	return new Response(null, { status: 200, headers });
}
