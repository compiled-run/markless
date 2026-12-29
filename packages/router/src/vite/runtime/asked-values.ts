import { PAGE_VALUES_HEADER, PAGE_VALUES_PATH_PREFIX } from '@markless/web/fns/page-values-protocol';
import { __marklessLocationInHeader } from '../../index.ts';

// A GET follows each of these with a GET.
const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/** The page and the names, still encoded, that a values address holds; undefined for any other address. */
export function valuesAddress(url: URL, prefix = PAGE_VALUES_PATH_PREFIX): { readonly page: URL; readonly names: string } | undefined {
	if (!url.pathname.startsWith(`${prefix}/`)) return undefined;
	const rest = url.pathname.slice(prefix.length + 1);
	const slash = rest.indexOf('/');
	const page = new URL(url);
	page.pathname = slash < 0 ? '/' : rest.slice(slash);
	return { page, names: slash < 0 ? rest : rest.slice(0, slash) };
}

/** The named values, or undefined when a name is malformed. */
export function askedGraphNodeIds(names: string): ReadonlySet<string> | undefined {
	try {
		return new Set(names.split(',').filter(Boolean).map((name) => decodeURIComponent(name.replace(/~/g, '%'))));
	} catch {
		return undefined;
	}
}

/** Whether a page asks for its loaded values, rather than a browser visiting that address. */
export function asksForValues(request: Request | undefined, prefix = PAGE_VALUES_PATH_PREFIX): boolean {
	return (
		request?.method === 'GET' &&
		request.headers.has(PAGE_VALUES_HEADER) &&
		new URL(request.url).pathname.startsWith(`${prefix}/`)
	);
}

/** An answer to a page asking for its values: a redirect names its location instead of sending the ask to another page. */
export function answerAskedValues<Answer>(url: URL, answer: Answer): Answer | Response {
	return __marklessLocationInHeader(answer, url, REDIRECTS) ?? answer;
}

/** A visit to a values address, typed or shared, goes to the page it names. */
export function visitPage(page: URL): Response {
	// A path that starts with two slashes would name another site.
	const location = page.pathname.replace(/^\/+/, '/') + page.search;
	return new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store' } });
}
