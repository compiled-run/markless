import * as v from 'valibot';

export const DecisionCandidate = v.object({
	vendorId: v.number(),
	vendorName: v.string(),
	quoteId: v.number(),
	amountCents: v.number(),
	distanceKm: v.number(),
	lostBecause: v.nullable(v.string()),
});

export const Decision = v.object({
	vendorId: v.nullable(v.number()),
	quoteId: v.nullable(v.number()),
	reason: v.string(),
	evidence: v.object({ candidates: v.array(DecisionCandidate) }),
});

export const DecisionEvidence = v.object({
	reason: v.string(),
	candidates: v.array(DecisionCandidate),
});

export type DecisionCandidate = v.InferOutput<typeof DecisionCandidate>;
export type DecisionEvidence = v.InferOutput<typeof DecisionEvidence>;
