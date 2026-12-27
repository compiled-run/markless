import { cookieHeaderAfter } from './set-cookies.ts';

interface RenderingPage {
	readonly request: Request;
	readonly url: URL;
	/** The Set-Cookie headers middleware put on this page's answer. */
	readonly setCookies: readonly string[];
}
interface PageFetchHost {
	readonly serverFetch: (url: string, init: RequestInit, context: Request) => Promise<Response>;
	/** The page each piece of running code renders, across its awaits. */
	readonly pages: {
		getStore(): RenderingPage | undefined;
		run<Result>(page: RenderingPage | undefined, render: () => Result): Result;
	};
}

// What a browser adds to a request to its own origin, or speaks for the same visitor.
const VISITOR_HEADERS = ['cookie', 'authorization', 'accept-language'];
const REDIRECTS = 20;

let host: PageFetchHost | undefined;

/** Runs a page's render so that a relative address its code gives to `fetch` is answered by this server, as the visitor's own request. */
export function renderWithPageFetch<Result>(
	server: PageFetchHost,
	request: Request,
	url: URL,
	setCookies: readonly string[],
	render: () => Result,
): Result {
	host = server;
	return server.pages.run({ request, url, setCookies }, render);
}

/** What `fetch` means in the app's own modules on the page server. */
export function pageFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const page =
		host && typeof input === 'string' && !URL.canParse(input)
			? host.pages.getStore()
			: undefined;
	return page ? fetchFromPage(host!, page, input as string, init) : globalThis.fetch(input, init);
}

async function fetchFromPage(
	{ pages, serverFetch }: PageFetchHost,
	page: RenderingPage,
	address: string,
	init: RequestInit = {},
): Promise<Response> {
	let url = new URL(address, page.url);
	for (let left = REDIRECTS; ; left--) {
		// A redirect to another site takes none of the headers meant for this one, as in a browser.
		if (url.origin !== page.url.origin)
			return globalThis.fetch(url, left === REDIRECTS ? init : { signal: init.signal });
		// An endpoint is no page: what it fetches means the same whoever called it.
		const answer = await pages.run(undefined, () =>
			serverFetch(
				url.href,
				{ ...init, headers: visitorHeaders(page, url, init) },
				page.request,
			),
		);
		const location =
			answer.status >= 300 && answer.status < 400 && answer.headers.get('location');
		const follows =
			(init.redirect ?? 'follow') === 'follow' &&
			(init.method ?? 'GET').toUpperCase() === 'GET';
		if (!location || !follows || left === 0) return answer;
		url = new URL(location, url);
	}
}

function visitorHeaders(page: RenderingPage, to: URL, init: RequestInit): Headers {
	const headers = new Headers(init.headers);
	headers.set('sec-fetch-site', 'same-origin');
	if (init.credentials === 'omit') return headers;
	for (const name of VISITOR_HEADERS) {
		const sent = page.request.headers.get(name);
		// The visitor's browser would send the cookies this answer sets with its next request.
		const value = name === 'cookie' ? cookieHeaderAfter(sent, page.setCookies, page.url, to) : sent;
		if (value !== null && !headers.has(name)) headers.set(name, value);
	}
	return headers;
}
