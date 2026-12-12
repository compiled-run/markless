import type { RuntimeGraph } from '@markless/runtime';

declare const __MARKLESS_DEV_ENABLED__: boolean;

// Code that runs once the page has changed (an after moment, a leaving row's handler) must not write state.
// Passes started by such a write land without calling anything at that moment again, so a write cannot loop.
const writtenAtMoment = new WeakSet<Promise<void>>();

/** Whether this pass was started by a write made where state must not be written. */
export const passWrittenAtMoment = (pass: Promise<void> | undefined): boolean => !!pass && writtenAtMoment.has(pass);

/**
 * Runs `call` and, when it started a pass no other write had already started, marks that pass and reports the
 * write naming `prop`. The write still lands. A write made after an `await` in `call` is not seen.
 */
export function callWithoutWrites<Result>(graph: RuntimeGraph, prop: string, call: () => Result): Result {
	const idle = graph.hasPendingFlush?.() === false;
	const result = call();
	const pass = idle && graph.hasPendingFlush?.() ? graph.pendingFlush?.() : undefined;
	if (pass) {
		writtenAtMoment.add(pass);
		if (typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__)
			reportWrite(new Error(`${prop} wrote state. It runs after the page has changed, so it must not write state: the write lands, but nothing at this moment runs again for it.`));
	}
	return result;
}

const reportWrite = (error: Error): void =>
	typeof reportError === 'function'
		? reportError(error)
		: queueMicrotask(() => {
				throw error;
			});
