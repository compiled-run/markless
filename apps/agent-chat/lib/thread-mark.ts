// What a thread's row in the sidebar says about its agent, by T3 Code's own status rules.
import { toServerClock } from '@t3tools/client-runtime/clock';
import { type EnvironmentThreadShell, resolveThreadWorkingStartedAt } from '@t3tools/client-runtime/state/models';
import { resolveThreadActivityTimestamp } from '@t3tools/client-runtime/state/thread-sort';
import { hasUnseenCompletion, resolveThreadListRowStatus, shouldRecedeThreadListRow, type ThreadListStatus } from '@t3tools/client-runtime/state/thread-status';
import { elapsedShort } from './git-rules.ts';

export interface ThreadMark {
	/** '' when there is nothing to know: the row then says when it last changed. */
	readonly label: string;
	readonly tone: 'resting' | 'busy' | 'waiting' | 'asks' | 'warns' | 'failed' | 'done';
	/** Its icon: a filled shape, the glyph cut out of it, and the lines beside it. */
	readonly shape: string;
	readonly glyph: string;
	readonly lines: string;
	/** What its time counts from, on this computer's clock; 0 when no time is shown. */
	readonly since: number;
	/** Nothing here waits for the reader, so the row steps back. */
	readonly recedes: boolean;
}

const RING = 'M10.1 2.182a10 10 0 0 1 3.8 0M13.9 21.818a10 10 0 0 1-3.8 0M17.609 3.721a10 10 0 0 1 2.69 2.7M2.182 13.9a10 10 0 0 1 0-3.8M20.279 17.609a10 10 0 0 1-2.7 2.69M21.818 10.1a10 10 0 0 1 0 3.8M3.721 6.391a10 10 0 0 1 2.7-2.69M6.391 20.279a10 10 0 0 1-2.69-2.7';
const DISC = 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0';
const SHIELD = 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z';
const ALERT = 'M12 7v5.5M12 16.5h.01';

type Look = Omit<ThreadMark, 'since' | 'recedes'>;
const drawn = (label: string, tone: Look['tone'], icon: Partial<Pick<Look, 'shape' | 'glyph' | 'lines'>>): Look => ({ label, tone, shape: '', glyph: '', lines: '', ...icon });

const RESTING = drawn('', 'resting', {});
const DONE = drawn('Done', 'done', { shape: DISC, glyph: 'm7.5 12 3 3 6-6' });
const LOOKS: Partial<Record<ThreadListStatus, Look>> = {
	preparing: drawn('Setting up', 'busy', { lines: RING }),
	working: drawn('Working', 'busy', { lines: RING }),
	waiting: drawn('Waiting', 'waiting', { lines: `${RING}M12 12h.01` }),
	approval: drawn('Approval', 'warns', { shape: SHIELD, glyph: 'M12 8v4M12 16h.01' }),
	input: drawn('Input', 'asks', { shape: DISC, glyph: 'M9.1 9a3 3 0 0 1 5.82 1c0 2-2.91 3-2.91 3M12 17h.01' }),
	action: drawn('Needs you', 'asks', { shape: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21a8 8 0 0 1 12-6.9V21z', lines: 'M20 13v4.5M20 21h.01' }),
	request: drawn('Request', 'asks', { shape: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 8 0 0 1 16 0z' }),
	limited: drawn('Limited', 'warns', { shape: DISC, glyph: ALERT }),
	failed: drawn('Failed', 'failed', { shape: DISC, glyph: ALERT }),
};

export function threadMark(thread: EnvironmentThreadShell): ThreadMark {
	const status = resolveThreadListRowStatus(thread);
	const isUnread = hasUnseenCompletion(thread);
	const look = LOOKS[status] ?? (isUnread ? DONE : RESTING);
	return {
		...look,
		since: sinceOf(thread, look.tone),
		recedes: shouldRecedeThreadListRow({ status, isUnread, isWoke: false, isActive: false, isSelected: false }),
	};
}

function sinceOf(thread: EnvironmentThreadShell, tone: ThreadMark['tone']): number {
	if (tone === 'resting') return Date.parse(resolveThreadActivityTimestamp(thread) ?? thread.updatedAt);
	const startedAt = tone === 'busy' ? resolveThreadWorkingStartedAt(thread) : tone === 'waiting' ? thread.latestRun?.completedAt : null;
	return startedAt == null ? 0 : Date.parse(startedAt) - toServerClock(thread.environmentId, 0);
}

/** The time a row shows: how long the agent has worked or waited, or how long ago the thread last changed. */
export function markTime(mark: ThreadMark, now: number): string {
	if (mark.since === 0) return '';
	return mark.tone === 'resting' ? ago(mark.since, now) : elapsedShort(mark.since, now);
}

function ago(since: number, now: number): string {
	const seconds = Math.max(0, (now - since) / 1000);
	if (seconds < 60) return 'now';
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
	if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h`;
	return `${Math.floor(seconds / 86_400)}d`;
}
