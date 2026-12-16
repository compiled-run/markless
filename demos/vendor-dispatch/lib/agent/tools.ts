import * as v from 'valibot';
import { jobPriorities, jobStates } from '../jobs/jobs.ts';
import { trades } from '../trades.ts';

export const QuoteForAgent = v.object({
	quoteId: v.number(),
	vendorId: v.number(),
	vendorName: v.string(),
	amountCents: v.number(),
	distanceKm: v.number(),
	eligible: v.boolean(),
	ineligibleBecause: v.nullable(v.string()),
});

export const QuotesForAgent = v.array(QuoteForAgent);

export const VendorHistory = v.object({
	vendorId: v.number(),
	vendorName: v.string(),
	jobsCompleted: v.number(),
	declines: v.number(),
	lateConfirmations: v.number(),
});

export const JobForAgent = v.object({
	title: v.string(),
	trade: v.picklist(trades),
	description: v.nullable(v.string()),
	priority: v.nullable(v.picklist(jobPriorities)),
	state: v.picklist(jobStates),
	siteName: v.string(),
});

export const TimelineEntry = v.object({
	at: v.date(),
	kind: v.string(),
	fromState: v.nullable(v.string()),
	toState: v.nullable(v.string()),
	actor: v.string(),
});

export const Timeline = v.array(TimelineEntry);

export type QuoteForAgent = v.InferOutput<typeof QuoteForAgent>;
export type VendorHistory = v.InferOutput<typeof VendorHistory>;
export type JobForAgent = v.InferOutput<typeof JobForAgent>;
export type TimelineEntry = v.InferOutput<typeof TimelineEntry>;
