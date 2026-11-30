import type { SsrContainerParts } from '@markless/web/render-to-string';

/** A POST carrying this header is answered with the page as parts, for a page that joins this app into its own. */
export const PAGE_PARTS_HEADER = 'x-markless-page-parts';

// Only a POST: no cache that keys on the URL alone ever answers it with the page's html.
export const isPagePartsRequest = (request: Request): boolean =>
	request.method === 'POST' && request.headers.has(PAGE_PARTS_HEADER);

/** A page of one app, as the parts another app's page needs to show it in place. */
export type PageParts = SsrContainerParts & {
	/** The Markless version the app was built with; apps on one page must share it. */
	readonly version: string;
	/** The URL prefix the app's files live under, which scopes its import map on the joined page. */
	readonly base: string;
	readonly importMap: { readonly imports: Readonly<Record<string, string>> };
};

export function pagePartsResponse(parts: PageParts, init: ResponseInit): Response {
	const headers = new Headers(init.headers);
	headers.set('content-type', 'application/json;charset=utf-8');
	headers.set('cache-control', 'no-store');
	return new Response(JSON.stringify(parts), { ...init, headers });
}
