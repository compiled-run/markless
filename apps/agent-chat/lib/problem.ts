// What went wrong, as T3's banner over a conversation says it.
import { deriveThreadRuntime } from '@t3tools/client-runtime/state/thread-execution';
import type { OrchestrationV2ThreadProjection } from '@t3tools/contracts';

export interface Problem {
	/** Tells one failure from the next, for the ones put away. */
	readonly key: string;
	/** '' for none. */
	readonly text: string;
	readonly short: string;
	/** There is more than the short text shows. */
	readonly isLong: boolean;
	/** A usage limit is a warning, not an error. */
	readonly isLimit: boolean;
}

export const NO_PROBLEM: Problem = { key: '', text: '', short: '', isLong: false, isLimit: false };

/** Some agents answer with a JSON body; its message is what a reader wants. */
function messageIn(error: string): string {
	try {
		const body: unknown = JSON.parse(error);
		const inner = body !== null && typeof body === 'object' && 'error' in body ? body.error : null;
		const text = inner !== null && typeof inner === 'object' && 'message' in inner ? inner.message : null;
		return typeof text === 'string' && text.trim() !== '' ? text : error;
	} catch {
		return error;
	}
}

export function problemOf(key: string, text: string, isLimit = false): Problem {
	const short = messageIn(text);
	return { key: `${key}\0${text}`, text, short, isLong: short !== text || text.length > 180 || text.includes('\n'), isLimit };
}

/** Why the thread's last run failed. */
export function runProblem(projection: OrchestrationV2ThreadProjection): Problem {
	const runtime = deriveThreadRuntime(projection);
	if (!runtime?.lastError) return NO_PROBLEM;
	return problemOf(`${projection.thread.id}\0${runtime.lastErrorSource ?? ''}`, runtime.lastError, runtime.lastErrorClass === 'usage_limit');
}
