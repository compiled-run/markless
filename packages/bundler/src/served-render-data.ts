// The render data a server-rendered page's browser loads: only what it can still render itself
// (the compiler's `servedRenderData`). Everything else is already in the served HTML.
import { parsePath, withQuery } from 'ufo';

export const MARKLESS_SERVED_RENDER_DATA_QUERY = 'markless-served';

/** The served spelling of a render-data source request. */
export function servedRenderDataSourceReference(source: string): string {
	return withQuery(source, { [MARKLESS_SERVED_RENDER_DATA_QUERY]: null });
}

/** Before the encoded id of a component file: the render data of it a served page can still draw itself. */
export const SERVED_RENDER_DATA_PREFIX = 'virtual:markless:render-data-served:';

/** Before the encoded id of a component file whose records its full and its served render data read from here, so a page loading both holds one copy. */
export const SHARED_RECORDS_PREFIX = 'virtual:markless:render-data-shared:';

/** Before the encoded id of the route whose pages may name the records this virtual module finds. */
export const COMPILED_RECORDS_PREFIX = 'virtual:markless:render-data-records:';

export function isServedRenderDataRequest(id: string): boolean {
	return new URLSearchParams(parsePath(id).search).has(MARKLESS_SERVED_RENDER_DATA_QUERY);
}
