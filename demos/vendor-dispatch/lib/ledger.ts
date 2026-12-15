import * as v from 'valibot';
import { Timestamp } from './timestamp.ts';

export const JobIdParam = v.pipe(v.string(), v.digits(), v.transform(Number));

export const CreateLedgerEntryRequest = v.object({
	amountCents: v.pipe(
		v.number('Enter an amount in cents'),
		v.safeInteger('Enter whole cents'),
		v.minValue(1, 'Enter an amount above zero'),
	),
	memo: v.optional(v.pipe(v.string(), v.trim())),
});

export const LedgerKind = v.picklist(['invoice', 'payment', 'refund']);

export const LedgerEntry = v.object({
	id: v.number(),
	jobId: v.number(),
	kind: LedgerKind,
	amountCents: v.number(),
	memo: v.nullable(v.string()),
	createdAt: Timestamp,
});

export const LedgerEntryList = v.array(LedgerEntry);

export const Balance = v.object({
	jobId: v.number(),
	balanceCents: v.number(),
});

export type NewLedgerEntry = v.InferOutput<typeof CreateLedgerEntryRequest>;
export type LedgerKind = v.InferOutput<typeof LedgerKind>;
export type LedgerEntry = v.InferOutput<typeof LedgerEntry>;
export type Balance = v.InferOutput<typeof Balance>;
