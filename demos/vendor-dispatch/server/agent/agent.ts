import type { TransactionSql } from 'postgres';
import { stateInWords } from '../../lib/jobs/states.ts';
import type { Job } from '../../lib/jobs/jobs.ts';
import type { AgentRun, Decision } from '../../lib/quotes/quotes.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { ConflictError } from '../errors.ts';
import { appendEvent, type Evidence } from '../jobs/events.ts';
import { hasState, lockJob, transition } from '../jobs/jobs.ts';
import { type QuoteCandidate, quoteCandidates } from '../vendors.ts';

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

export async function runAgent(jobId: number, clock: Clock): Promise<AgentRun> {
	return await sql.begin(async (transaction) => {
		const job = await lockJob(transaction, jobId);
		if (!hasState(job, 'quoting')) {
			const state = stateInWords(job.state);
			throw new ConflictError(
				`Job ${jobId} is ${state}; the agent only decides quoting jobs`,
			);
		}
		const decision = decide(job, await quoteCandidates(jobId, clock, transaction));
		const recorded = await recordDecision(transaction, jobId, decision, clock);

		const { quoteId } = decision;
		if (quoteId !== null) {
			await transition(transaction, job, 'awaiting_approval', 'agent', clock, { quoteId });
			await proposeQuote(transaction, jobId, quoteId);
		}
		return { ...decision, recorded };
	});
}

async function recordDecision(
	transaction: TransactionSql,
	jobId: number,
	decision: Decision,
	clock: Clock,
): Promise<boolean> {
	const { vendorId, quoteId, reason, evidence } = decision;
	const recorded = { vendorId, quoteId, reason, ...evidence };
	if (await repeatsLatestDecision(transaction, jobId, recorded)) return false;

	const event = {
		jobId,
		kind: 'agent_decision',
		fromState: null,
		toState: null,
		actor: 'agent',
		evidence: recorded,
	} as const;
	await appendEvent(transaction, event, clock);
	return true;
}

async function repeatsLatestDecision(
	transaction: TransactionSql,
	jobId: number,
	evidence: Evidence,
): Promise<boolean> {
	const [latest] = await transaction<{ same: boolean }[]>`
		select evidence = ${transaction.json(evidence)} as same
		from job_events
		where job_id = ${jobId} and kind = 'agent_decision'
		order by id desc
		limit 1
	`;
	return latest?.same ?? false;
}

export async function proposeQuote(
	transaction: TransactionSql,
	jobId: number,
	quoteId: number,
): Promise<void> {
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
