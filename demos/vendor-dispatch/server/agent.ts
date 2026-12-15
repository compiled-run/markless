import type { TransactionSql } from 'postgres';
import { stateInWords } from '../lib/job-states.ts';
import type { Job } from '../lib/jobs.ts';
import type { Decision } from '../lib/quotes.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError } from './errors.ts';
import { appendEvent } from './events.ts';
import { hasState, lockJob, transition } from './jobs.ts';
import { type QuoteCandidate, quoteCandidates } from './vendors.ts';

export function decide(job: Pick<Job, 'trade'>, rankedCandidates: QuoteCandidate[]): Decision {
	const winner = rankedCandidates.find((candidate) => candidate.disqualifiedBecause === null);
	const candidates = rankedCandidates.map((candidate) => ({
		vendorId: candidate.vendorId,
		vendorName: candidate.vendorName,
		quoteId: candidate.quoteId,
		amountCents: candidate.amountCents,
		distanceKm: candidate.distanceKm,
		lostBecause: candidate.disqualifiedBecause ?? lostTo(winner, candidate),
	}));
	if (!winner) {
		const reason = `No qualified ${job.trade} vendor in range has quoted`;
		return { vendorId: null, quoteId: null, reason, evidence: { candidates } };
	}
	return {
		vendorId: winner.vendorId,
		quoteId: winner.quoteId,
		reason: `${winner.vendorName} is the cheapest qualified ${job.trade} vendor in range`,
		evidence: { candidates },
	};
}

export async function runAgent(jobId: number, clock: Clock): Promise<Decision> {
	return await sql.begin(async (transaction) => {
		const job = await lockJob(transaction, jobId);
		if (!hasState(job, 'quoting')) {
			const state = stateInWords(job.state);
			throw new ConflictError(
				`Job ${jobId} is ${state}; the agent only decides quoting jobs`,
			);
		}
		const decision = decide(job, await quoteCandidates(jobId, clock, transaction));
		const { vendorId, quoteId, reason, evidence } = decision;

		const event = {
			jobId,
			kind: 'agent_decision',
			fromState: null,
			toState: null,
			actor: 'agent',
			evidence: { vendorId, quoteId, reason, ...evidence },
		} as const;
		await appendEvent(transaction, event, clock);
		if (quoteId !== null) {
			await transition(transaction, job, 'awaiting_approval', 'agent', clock, { quoteId });
			await proposeQuote(transaction, jobId, quoteId);
		}
		return decision;
	});
}

async function proposeQuote(transaction: TransactionSql, jobId: number, quoteId: number) {
	await transaction`
		update jobs
		set proposed_quote_id = ${quoteId}
		where id = ${jobId}
	`;
}

function lostTo(winner: QuoteCandidate | undefined, candidate: QuoteCandidate): string | null {
	if (!winner || candidate.quoteId === winner.quoteId) return null;
	if (candidate.amountCents > winner.amountCents) return 'higher price';
	if (candidate.distanceKm > winner.distanceKm) return 'same price, farther away';
	return 'same price and distance, higher vendor id';
}
