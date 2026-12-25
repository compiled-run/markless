// What the end of a conversation says while its messages are on their way, in T3's words.
import { resolveThreadSyncPhase, type EnvironmentThreadStatus } from '@t3tools/client-runtime/state/threads';

export interface ThreadSync {
	/** `lost`: the thread cannot be shown at all. */
	readonly phase: 'none' | 'loading' | 'syncing' | 'failed' | 'lost';
	readonly text: string;
}

export const SYNCED: ThreadSync = { phase: 'none', text: '' };
export const LOADING: ThreadSync = { phase: 'loading', text: 'Loading messages...' };

/** `error` is '' while nothing went wrong. */
export function threadSync(status: EnvironmentThreadStatus, hasMessages: boolean, error: string): ThreadSync {
	if (!hasMessages && status === 'deleted') return { phase: 'lost', text: 'Could not load this thread' };
	if (!hasMessages && error !== '') return { phase: 'lost', text: error };
	const phase = resolveThreadSyncPhase({ detailExists: hasMessages, shellExists: true, status, hasError: error !== '' });
	if (phase === 'loading') return LOADING;
	if (phase === 'syncing') return { phase, text: 'Syncing messages...' };
	if (phase === 'failed') return { phase, text: 'Could not sync messages' };
	return SYNCED;
}
