import { PAGE_VALUES_HEADER } from '@markless/web/fns/page-values-protocol';
import { locationInHeader } from '../../redirect-location.ts';

// A GET follows each of these with a GET.
const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/** Whether a page asks its own address for its loaded values, rather than a browser loading that address. */
export function asksForValues(request: Request | undefined): boolean {
	return request?.method === 'GET' && request.headers.has(PAGE_VALUES_HEADER);
}

/** An answer to a page asking for its values: a redirect names its location instead of sending the ask to another page. */
export function answerAskedValues<Answer>(url: URL, answer: Answer): Answer | Response {
	return locationInHeader(answer, url, REDIRECTS) ?? answer;
}
