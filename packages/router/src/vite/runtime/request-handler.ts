import { defineHandler } from 'nitro';
import {
	__marklessAnswerInPlace,
	__marklessCreateHttpContext,
	__marklessRefuseCrossSiteWrite,
} from '../../index.ts';
import { answerAskedValues, asksForValues } from './asked-values.ts';

export type RequestFileHandler = (http: ReturnType<typeof __marklessCreateHttpContext>) => unknown;
export type RequestFileEvent = Parameters<typeof __marklessCreateHttpContext>[0];

export const runRequestFile = (handler: RequestFileHandler, event: RequestFileEvent) =>
	handler(__marklessCreateHttpContext(event));

/** A middleware/ file's default export, as the handler Nitro runs; `valuesPrefix` when the app answers in a folder of its site. */
export function middlewareHandler(handler: RequestFileHandler, valuesPrefix?: string) {
	return defineHandler((event) =>
		asksForValues(event.req, valuesPrefix)
			? Promise.resolve(runRequestFile(handler, event)).then((answer) => answerAskedValues(event.url, answer))
			: runRequestFile(handler, event),
	);
}

/** An api/ file's default export, as the route Nitro runs: a browser's write from another site is refused first. */
export function endpointHandler(
	handler: RequestFileHandler,
	answer: (event: RequestFileEvent) => unknown = (event) => runRequestFile(handler, event),
) {
	return defineHandler(
		async (event) =>
			__marklessRefuseCrossSiteWrite(event) ??
			__marklessAnswerInPlace(event, await answer(event)),
	);
}
