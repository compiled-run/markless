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
	// A Worker's relay to the object holding the pages' connections; a write before it is installed would reach no page.
	changesRelayReady?: Promise<unknown>,
) {
	return defineHandler(async (event) => {
		if (changesRelayReady) await changesRelayReady;
		const refused = __marklessRefuseCrossSiteWrite(event);
		if (refused) return refused;
		const answered = await answer(event);
		reportWrite(event, answered);
		return __marklessAnswerInPlace(event, answered);
	});
}

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

// A write an api/ route answered below 400 changed the app's data, so open pages ask again for what they show.
function reportWrite(event: RequestFileEvent, answered: unknown): void {
	const request = (event as { readonly req?: Request }).req;
	if (!request || READS.has(request.method)) return;
	const status = (answered as { readonly status?: unknown } | null)?.status;
	const code = typeof status === 'number' ? status : ((event as { readonly res?: { readonly status?: number } }).res?.status ?? 200);
	if (code >= 400) return;
	const viewer = request.headers.get(CHANGES_VIEWER_HEADER);
	heard(viewer ? { viewer } : {});
}
