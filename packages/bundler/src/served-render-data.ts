// The render data a server-rendered page's browser loads: only what it can still render itself
// (the compiler's `servedRenderData`). Everything else is already in the served HTML.
import { parsePath, withQuery } from 'ufo';

export const MARKLESS_SERVED_RENDER_DATA_QUERY = 'markless-served';

/** The served spelling of a render-data source request. */
export function servedRenderDataSourceReference(source: string): string {
	return withQuery(source, { [MARKLESS_SERVED_RENDER_DATA_QUERY]: null });
}

export const MARKLESS_COMPILED_RECORDS_QUERY = 'markless-records';
/** Before the encoded id of the module whose compiled records a virtual module holds. */
export const COMPILED_RECORDS_PREFIX = 'virtual:markless:render-data-records:';

/** The request for only the compiled records beside a source's served render data. */
export function compiledRecordsSourceReference(source: string): string {
	return withQuery(servedRenderDataSourceReference(source), { [MARKLESS_COMPILED_RECORDS_QUERY]: null });
}

export function isCompiledRecordsRequest(id: string): boolean {
	return new URLSearchParams(parsePath(id).search).has(MARKLESS_COMPILED_RECORDS_QUERY);
}

export function isServedRenderDataRequest(id: string): boolean {
	return new URLSearchParams(parsePath(id).search).has(MARKLESS_SERVED_RENDER_DATA_QUERY);
}
