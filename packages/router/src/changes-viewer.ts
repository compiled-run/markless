// Headers that describe a request rather than the person making it; a check sends a page load's values instead.
const REQUEST_ONLY_HEADERS = new Set([
	'accept',
	'accept-encoding',
	'cache-control',
	'pragma',
	'last-event-id',
	'upgrade',
	'connection',
	'keep-alive',
	'priority',
	'origin',
	'referer',
	'upgrade-insecure-requests',
	'purpose',
	'sec-purpose',
	'content-length',
	'content-type',
]);
const PAGE_LOAD_HEADERS = [
	['accept', 'text/html'],
	['sec-fetch-dest', 'document'],
	['sec-fetch-mode', 'navigate'],
] as const;

const requestOnly = (name: string) =>
	REQUEST_ONLY_HEADERS.has(name) || name.startsWith('sec-fetch-') || name.startsWith('sec-websocket-') || name.startsWith('x-markless-');

/** A changes connection's headers as a page load of the same person sends them. */
export function pageRequestHeaders(connection: Headers): Headers {
	const headers = new Headers();
	for (const [name, value] of connection) if (!requestOnly(name)) headers.set(name, value);
	for (const [name, value] of PAGE_LOAD_HEADERS) headers.set(name, value);
	return headers;
}

// Viewers share a check only when every header that can say who is asking matches: a load can read any of them through a request context.
export function changesLoadKey(url: URL, headers: Headers, locals: object | undefined): string {
	let localsText: string;
	try {
		localsText = JSON.stringify(locals ?? null) ?? '';
	} catch {
		localsText = `unshared:${Math.random()}`;
	}
	return JSON.stringify([url.pathname + url.search, [...headers].sort(([left], [right]) => (left < right ? -1 : 1)), localsText]);
}

/** Who sent a request, as far as a write naming its own page's connection must match it. */
export function changesWho(headers: Headers): string {
	return JSON.stringify([headers.get('cookie'), headers.get('authorization')]);
}
