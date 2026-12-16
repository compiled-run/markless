import * as v from 'valibot';
import { Actor, Cents, Id, Timestamp } from '../fields.ts';

export const CreateQuoteRequest = v.object({
	vendorId: Id,
	amountCents: Cents,
});

export const QuoteActionRequest = v.object({ actor: Actor });

export const QuoteStatus = v.picklist(['pending', 'approved', 'rejected']);

export const Quote = v.object({
	id: v.number(),
	jobId: v.number(),
	vendorId: v.number(),
	amountCents: v.number(),
	status: QuoteStatus,
	createdAt: Timestamp,
});

export const QuoteOffer = v.object({
	...Quote.entries,
	vendorName: v.string(),
	distanceKm: v.number(),
});

export const AssignmentStatus = v.picklist(['offered', 'confirmed', 'declined']);

export const Assignment = v.object({
	id: v.number(),
	jobId: v.number(),
	vendorId: v.number(),
	quoteId: v.number(),
	status: AssignmentStatus,
	createdAt: Timestamp,
});

export const CandidateEvidence = v.object({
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
	evidence: v.object({ candidates: v.array(CandidateEvidence) }),
});

export const AgentRun = v.object({
	...Decision.entries,
	recorded: v.boolean(),
});

export const DecisionEvidence = v.object({
	reason: v.string(),
	candidates: v.array(CandidateEvidence),
});

export type NewQuote = v.InferOutput<typeof CreateQuoteRequest>;
export type QuoteStatus = v.InferOutput<typeof QuoteStatus>;
export type Quote = v.InferOutput<typeof Quote>;
export type QuoteOffer = v.InferOutput<typeof QuoteOffer>;
export type Assignment = v.InferOutput<typeof Assignment>;
export type AssignmentStatus = v.InferOutput<typeof AssignmentStatus>;
export type CandidateEvidence = v.InferOutput<typeof CandidateEvidence>;
export type Decision = v.InferOutput<typeof Decision>;
export type AgentRun = v.InferOutput<typeof AgentRun>;
