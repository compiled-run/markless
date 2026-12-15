import * as v from 'valibot';
import { Actor, Id, Timestamp } from './fields.ts';

export const CreateQuoteRequest = v.object({
	vendorId: Id,
	amountCents: v.pipe(
		v.number('Enter an amount in cents'),
		v.integer('Enter whole cents'),
		v.minValue(1),
	),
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

export const QuoteOffer = v.object({
	...Quote.entries,
	vendorName: v.string(),
	distanceKm: v.number(),
});

export type NewQuote = v.InferOutput<typeof CreateQuoteRequest>;
export type QuoteStatus = v.InferOutput<typeof Quote>['status'];
export type QuoteOffer = v.InferOutput<typeof QuoteOffer>;
export type Assignment = v.InferOutput<typeof Assignment>;
