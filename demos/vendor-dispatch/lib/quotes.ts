import * as v from 'valibot';
import { Actor, Cents, Id, Timestamp } from './fields.ts';

export const CreateQuoteRequest = v.object({
	vendorId: Id,
	amountCents: Cents,
});

export const QuoteActionRequest = v.object({ actor: Actor });

export const Quote = v.object({
	id: v.number(),
	jobId: v.number(),
	vendorId: v.number(),
	amountCents: v.number(),
	status: v.picklist(['pending', 'approved', 'rejected']),
	createdAt: Timestamp,
});

export const Assignment = v.object({
	id: v.number(),
	jobId: v.number(),
	vendorId: v.number(),
	quoteId: v.number(),
	createdAt: Timestamp,
});

export const Decision = v.object({
	vendorId: v.nullable(v.number()),
	quoteId: v.nullable(v.number()),
	reason: v.string(),
	evidence: v.object({
		candidates: v.array(
			v.object({
				vendorId: v.number(),
				vendorName: v.string(),
				quoteId: v.number(),
				amountCents: v.number(),
				distanceKm: v.number(),
				lostBecause: v.nullable(v.string()),
			}),
		),
	}),
});

export type NewQuote = v.InferOutput<typeof CreateQuoteRequest>;
