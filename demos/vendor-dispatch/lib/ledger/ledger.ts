import * as v from 'valibot';
import { Cents, Text, Timestamp } from '../fields.ts';

const Memo = Text(500, 'Enter a memo or leave it out');

export const CreateLedgerEntryRequest = v.object({
	amountCents: Cents,
	memo: v.optional(Memo),
});

const Pounds = v.pipe(
	v.string('Enter an amount in pounds'),
	v.trim(),
	v.regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount in pounds, like 12.50'),
	v.transform(poundsToCents),
	Cents,
);

export const CreateLedgerEntryForm = v.pipe(
	v.object({ amount: Pounds, memo: v.optional(v.union([v.literal(''), Memo])) }),
	v.transform(({ amount, memo }) => ({ amountCents: amount, memo: memo || undefined })),
);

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

function poundsToCents(amount: string): number {
	const [pounds = '0', pence = '0'] = amount.split('.');
	return Number(pounds) * 100 + Number(pence.padEnd(2, '0'));
}
