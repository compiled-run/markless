import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError } from './errors.ts';
import { appendEvent } from './events.ts';
import { getJob, hasState, type Job, transition } from './jobs.ts';
import { type QuoteCandidate, quoteCandidates } from './vendors.ts';

export type CandidateEvidence = {
	vendorId: number;
	vendorName: string;
	quoteId: number;
	amountCents: number;
	distanceKm: number;
	lostBecause: string | null;
};

export type Decision = {
	vendorId: number | null;
	quoteId: number | null;
	reason: string;
	evidence: { candidates: CandidateEvidence[] };
};

export function decide(job: Pick<Job, 'trade'>, candidates: QuoteCandidate[]): Decision {
	const qualified = candidates
		.filter((candidate) => disqualification(job, candidate) === null)
		.sort(
			(first, second) =>
				first.amountCents - second.amountCents ||
				first.distanceKm - second.distanceKm ||
				first.vendorId - second.vendorId,
		);
	const winner = qualified.at(0);
	const evidence = candidates.map((candidate) => ({
		vendorId: candidate.vendorId,
		vendorName: candidate.vendorName,
		quoteId: candidate.quoteId,
		amountCents: candidate.amountCents,
		distanceKm: candidate.distanceKm,
		lostBecause: disqualification(job, candidate) ?? (winner ? lostTo(winner, candidate) : null),
	}));
	if (!winner) {
		const reason = `No qualified ${job.trade} vendor in range has quoted`;
		return { vendorId: null, quoteId: null, reason, evidence: { candidates: evidence } };
	}
	return {
		vendorId: winner.vendorId,
		quoteId: winner.quoteId,
		reason: `${winner.vendorName} is the cheapest qualified ${job.trade} vendor in range`,
		evidence: { candidates: evidence },
	};
}

function disqualification(job: Pick<Job, 'trade'>, candidate: QuoteCandidate): string | null {
	if (!candidate.active) return 'vendor is inactive';
	if (!candidate.hasTrade) return `vendor does not do ${job.trade}`;
	if (!candidate.licenceValid) return `${job.trade} licence has expired`;
	if (candidate.distanceKm > candidate.serviceRadiusKm) return 'site is outside the vendor service radius';
	return null;
}

function lostTo(winner: QuoteCandidate, candidate: QuoteCandidate): string | null {
	if (candidate.quoteId === winner.quoteId) return null;
	if (candidate.amountCents > winner.amountCents) return 'higher price';
	if (candidate.distanceKm > winner.distanceKm) return 'same price, farther away';
	return 'same price and distance, higher vendor id';
}

export async function runAgent(jobId: number, clock: Clock): Promise<Decision> {
	return await sql.begin(async (transaction) => {
		const job = await getJob(jobId);
		if (!hasState(job, 'quoting')) {
			throw new ConflictError(`Job ${jobId} is ${job.state}; the agent only decides quoting jobs`);
		}
		const decision = decide(job, await quoteCandidates(jobId, clock));
		const { vendorId, quoteId, reason, evidence } = decision;
		await appendEvent(
			transaction,
			{
				jobId,
				kind: 'agent_decision',
				fromState: null,
				toState: null,
				actor: 'agent',
				evidence: { vendorId, quoteId, reason, ...evidence },
			},
			clock,
		);
		if (decision.quoteId !== null) {
			await transition(transaction, job, 'awaiting_approval', 'agent', clock, { quoteId: decision.quoteId });
		}
		return decision;
	});
}
