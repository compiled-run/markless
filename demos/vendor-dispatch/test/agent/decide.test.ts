import { expect, test } from 'vitest';
import type { Job } from '../../lib/jobs/jobs.ts';
import { decide } from '../../server/agent/agent.ts';
import type { QuoteCandidate } from '../../server/vendors.ts';

const job: Pick<Job, 'trade'> = { trade: 'plumbing' };

function candidate(
	vendorId: number,
	amountCents: number,
	facts: Partial<QuoteCandidate> = {},
): QuoteCandidate {
	return {
		quoteId: vendorId * 10,
		vendorId,
		vendorName: `Vendor ${vendorId}`,
		amountCents,
		distanceKm: 5,
		disqualifiedBecause: null,
		...facts,
	};
}

function lostBecause(candidates: QuoteCandidate[]) {
	return decide(job, candidates).evidence.candidates.map((evidence) => [
		evidence.vendorId,
		evidence.lostBecause,
	]);
}

test('the first qualified row of the ranked query is chosen, with its quote and a reason', () => {
	const decision = decide(job, [
		candidate(2, 700),
		candidate(3, 800),
		candidate(1, 100, { disqualifiedBecause: 'vendor is inactive' }),
	]);
	expect(decision).toMatchObject({
		vendorId: 2,
		quoteId: 20,
		reason: 'Vendor 2 is the cheapest qualified plumbing vendor in range',
	});
});

test('every candidate appears in the evidence in rank order, with its price, distance and why it lost', () => {
	const decision = decide(job, [
		candidate(2, 700, { distanceKm: 8 }),
		candidate(1, 900, { distanceKm: 3 }),
	]);
	expect(decision.evidence.candidates).toEqual([
		{
			vendorId: 2,
			vendorName: 'Vendor 2',
			quoteId: 20,
			amountCents: 700,
			distanceKm: 8,
			lostBecause: null,
		},
		{
			vendorId: 1,
			vendorName: 'Vendor 1',
			quoteId: 10,
			amountCents: 900,
			distanceKm: 3,
			lostBecause: 'higher price',
		},
	]);
});

test('a disqualified candidate keeps the reason the query gave it', () => {
	expect(
		lostBecause([
			candidate(2, 500),
			candidate(1, 100, { disqualifiedBecause: 'vendor does not do plumbing' }),
		]),
	).toEqual([
		[2, null],
		[1, 'vendor does not do plumbing'],
	]);
});

test('a qualified loser is told whether price, distance or vendor id ranked it lower', () => {
	expect(
		lostBecause([
			candidate(2, 500),
			candidate(3, 500),
			candidate(1, 500, { distanceKm: 9 }),
			candidate(4, 600),
		]),
	).toEqual([
		[2, null],
		[3, 'same price and distance, higher vendor id'],
		[1, 'same price, farther away'],
		[4, 'higher price'],
	]);
});

test('with no qualified candidate there is no choice, and the evidence still lists everyone', () => {
	const decision = decide(job, [
		candidate(1, 500, { disqualifiedBecause: 'vendor is inactive' }),
	]);
	expect(decision).toEqual({
		vendorId: null,
		quoteId: null,
		reason: 'No qualified plumbing vendor in range has quoted',
		evidence: {
			candidates: [
				{
					vendorId: 1,
					vendorName: 'Vendor 1',
					quoteId: 10,
					amountCents: 500,
					distanceKm: 5,
					lostBecause: 'vendor is inactive',
				},
			],
		},
	});
});
