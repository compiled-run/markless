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

function lostTo(winner: QuoteCandidate | undefined, candidate: QuoteCandidate): string | null {
	if (!winner || candidate.quoteId === winner.quoteId) return null;
	if (candidate.amountCents > winner.amountCents) return 'higher price';
	if (candidate.distanceKm > winner.distanceKm) return 'same price, farther away';
	return 'same price and distance, higher vendor id';
}

export async function runAgent(jobId: number, clock: Clock): Promise<Decision> {
	const job = await getJob(jobId);
	if (!hasState(job, 'quoting'))
		throw new ConflictError(
			`Job ${jobId} is ${job.state}; the agent only decides quoting jobs`,
		);
	const decision = decide(job, await quoteCandidates(jobId, clock));
	const { vendorId, quoteId, reason, evidence } = decision;
	return await sql.begin(async (transaction) => {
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
			await transition(transaction, job, 'awaiting_approval', 'agent', clock, {
				quoteId: decision.quoteId,
			});
		}
		return decision;
	});
}
