import { expect, test } from 'vitest';
import { decide } from '../server/agent.ts';
import type { Job } from '../server/jobs.ts';
import type { QuoteCandidate } from '../server/vendors.ts';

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
		serviceRadiusKm: 25,
		active: true,
		hasTrade: true,
		licenceValid: true,
		...facts,
	};
}

function lostBecause(candidates: QuoteCandidate[]) {
	return decide(job, candidates).evidence.candidates.map((evidence) => [
		evidence.vendorId,
		evidence.lostBecause,
	]);
}

test('the cheapest qualified candidate is chosen, with its quote and a reason', () => {
	const decision = decide(job, [candidate(1, 900), candidate(2, 700), candidate(3, 800)]);
	expect(decision).toMatchObject({
		vendorId: 2,
		quoteId: 20,
		reason: 'Vendor 2 is the cheapest qualified plumbing vendor in range',
	});
});

test('every candidate appears in the evidence with its price, distance and why it lost', () => {
	const decision = decide(job, [
		candidate(1, 900, { distanceKm: 3 }),
		candidate(2, 700, { distanceKm: 8 }),
	]);
	expect(decision.evidence.candidates).toEqual([
		{
			vendorId: 1,
			vendorName: 'Vendor 1',
			quoteId: 10,
			amountCents: 900,
			distanceKm: 3,
			lostBecause: 'higher price',
		},
		{
			vendorId: 2,
			vendorName: 'Vendor 2',
			quoteId: 20,
			amountCents: 700,
			distanceKm: 8,
			lostBecause: null,
		},
	]);
});

test('each rule disqualifies a cheaper candidate and names itself', () => {
	expect(
		lostBecause([
			candidate(1, 100, { active: false }),
			candidate(2, 200, { hasTrade: false, licenceValid: false }),
			candidate(3, 300, { licenceValid: false }),
			candidate(4, 400, { distanceKm: 30 }),
			candidate(5, 500),
		]),
	).toEqual([
		[1, 'vendor is inactive'],
		[2, 'vendor does not do plumbing'],
		[3, 'plumbing licence has expired'],
		[4, 'site is outside the vendor service radius'],
		[5, null],
	]);
});

test('a price tie goes to the nearer candidate, then to the lower vendor id', () => {
	expect(
		lostBecause([candidate(1, 500, { distanceKm: 9 }), candidate(3, 500), candidate(2, 500)]),
	).toEqual([
		[1, 'same price, farther away'],
		[3, 'same price and distance, higher vendor id'],
		[2, null],
	]);
});

test('a candidate exactly at the edge of its radius is in range', () => {
	expect(decide(job, [candidate(1, 500, { distanceKm: 25 })]).vendorId).toBe(1);
});

test('with no qualified candidate there is no choice, and the evidence still lists everyone', () => {
	const decision = decide(job, [candidate(1, 500, { active: false })]);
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
