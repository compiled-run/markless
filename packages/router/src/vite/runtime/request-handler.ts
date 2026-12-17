import { defineHandler } from 'nitro';
import {
	__marklessAnswerInPlace,
	__marklessCreateHttpContext,
	__marklessRefuseCrossSiteWrite,
} from '../../index.ts';
import { CHANGES_VIEWER_HEADER, heard } from '../../changes.ts';

export type RequestFileHandler = (http: ReturnType<typeof __marklessCreateHttpContext>) => unknown;
export type RequestFileEvent = Parameters<typeof __marklessCreateHttpContext>[0];

export const runRequestFile = (handler: RequestFileHandler, event: RequestFileEvent) =>
	handler(__marklessCreateHttpContext(event));

/** A middleware/ file's default export, as the handler Nitro runs. */
export function middlewareHandler(handler: RequestFileHandler) {
	return defineHandler((event) => runRequestFile(handler, event));
}

/** An api/ file's default export, as the route Nitro runs: a browser's write from another site is refused first. */
export function endpointHandler(
	handler: RequestFileHandler,
	answer: (event: RequestFileEvent) => unknown = (event) => runRequestFile(handler, event),
	afterWrite?: (event: RequestFileEvent) => void,
) {
	return defineHandler(async (event) => {
		const refused = __marklessRefuseCrossSiteWrite(event);
		if (refused) return refused;
		const answered = await answer(event);
		if (reportWrite(event, answered)) afterWrite?.(event);
		return __marklessAnswerInPlace(event, answered);
	});
}

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

// A write an api/ route answered below 400 changed the app's data, so open pages check what they show.
function reportWrite(event: RequestFileEvent, answered: unknown): boolean {
	const request = (event as { readonly req?: Request }).req;
	if (!request || READS.has(request.method)) return false;
	const status = (answered as { readonly status?: unknown } | null)?.status;
	const code = typeof status === 'number' ? status : ((event as { readonly res?: { readonly status?: number } }).res?.status ?? 200);
	if (code >= 400) return false;
	const viewer = request.headers.get(CHANGES_VIEWER_HEADER);
	heard(viewer ? { viewer } : {});
	return true;
}
