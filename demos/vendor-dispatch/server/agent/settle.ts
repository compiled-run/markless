import type { TransactionSql } from 'postgres';
import type { Job, JobState } from '../../lib/jobs/jobs.ts';
import { proposeQuote } from './agent.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { appendEvent } from '../jobs/events.ts';
import { hasState, lockJob, transition } from '../jobs/jobs.ts';
import { quoteCandidates } from '../vendors.ts';
import { scheduleFollowUp } from './tasks.ts';
import type { Conversed } from './converse.ts';
import { runEvidence } from './evidence.ts';
import { type Final, finalDecision } from './final.ts';
import { unseenQuotes } from './unseen-quotes.ts';

export type Attempt = { model: string; restarts: number; startedAt: Date };

export type Settled =
	| { kind: 'recorded'; final: Final; eventId: number }
	| { kind: 'not quoting'; state: JobState }
	| { kind: 'quotes changed' };

export const maxRestarts = 1;

export async function settle(
	jobId: number,
	conversed: Conversed,
	attempt: Attempt,
	clock: Clock,
): Promise<Settled> {
	return await sql.begin(async (transaction) => {
		const job = await lockJob(transaction, jobId);
		if (!hasState(job, 'quoting')) return { kind: 'not quoting', state: job.state };

		const candidates = await quoteCandidates(jobId, clock, transaction);
		const unseen = unseenQuotes(conversed.conversation, candidates);
		if (unseen.length > 0 && attempt.restarts < maxRestarts) return { kind: 'quotes changed' };

		const final = finalDecision(job, conversed.ending, candidates);
		const evidence = runEvidence({
			...attempt,
			conversed,
			final,
			candidates,
			finishedAt: clock.now(),
		});
		const event = {
			jobId,
			kind: 'agent_decision',
			fromState: null,
			toState: null,
			actor: 'agent',
			evidence,
		} as const;
		const recorded = await appendEvent(transaction, event, clock);
		await carryOut(transaction, job, final, clock);
		return { kind: 'recorded', final, eventId: recorded.id };
	});
}

async function carryOut(
	transaction: TransactionSql,
	job: Job<'quoting'>,
	final: Final,
	clock: Clock,
): Promise<void> {
	if (final.decision === 'need_more_quotes') {
		await scheduleFollowUp(transaction, job.id, clock);
		return;
	}
	if (final.decision === 'propose' && final.quoteId !== null) {
		const { quoteId } = final;
		await transition(transaction, job, 'awaiting_approval', 'agent', clock, { quoteId });
		await proposeQuote(transaction, job.id, quoteId);
	}
}
