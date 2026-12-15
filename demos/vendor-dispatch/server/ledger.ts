import type { ISql } from 'postgres';
import type { LedgerEntry, LedgerKind, NewLedgerEntry } from '../lib/ledger.ts';
import { followUpUnpaidInvoice } from '../lib/tasks.ts';
import { refundableCents } from './balance.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { enqueue } from './queue.ts';

export const invoiceFollowUpDays = 14;

export async function recordInvoice(
	clock: Clock,
	jobId: number,
	invoice: NewLedgerEntry,
): Promise<LedgerEntry | 'no such job'> {
	requireWholePositiveCents(invoice.amountCents);
	return await sql.begin(async (transaction) => {
		const created = await insertEntry(transaction, clock, jobId, 'invoice', invoice);
		if (created === 'no such job') return created;

		const followUpAt = daysAfter(clock.now(), invoiceFollowUpDays);
		const payload = { jobId, invoiceId: created.id };
		await enqueue(clock, followUpUnpaidInvoice, followUpAt, payload, transaction);
		return created;
	});
}

export async function recordPayment(
	clock: Clock,
	jobId: number,
	payment: NewLedgerEntry,
): Promise<LedgerEntry | 'no such job'> {
	return await insertEntry(sql, clock, jobId, 'payment', payment);
}

export async function recordRefund(
	clock: Clock,
	jobId: number,
	refund: NewLedgerEntry,
): Promise<LedgerEntry | 'no such job' | 'refund exceeds payments'> {
	requireWholePositiveCents(refund.amountCents);
	return await sql.begin(async (transaction) => {
		const jobs = await transaction<{ id: number }[]>`
			select id
			from jobs
			where id = ${jobId}
			for update
		`;
		if (jobs.length === 0) return 'no such job';

		const refundable = await refundableCents(transaction, jobId);
		if (refund.amountCents > refundable) return 'refund exceeds payments';

		return await insertEntry(transaction, clock, jobId, 'refund', refund);
	});
}

export async function listEntries(jobId: number): Promise<LedgerEntry[] | 'no such job'> {
	const jobs = await sql<{ id: number }[]>`
		select id
		from jobs
		where id = ${jobId}
	`;
	if (jobs.length === 0) return 'no such job';

	return await sql<LedgerEntry[]>`
		select *
		from ledger_entries
		where job_id = ${jobId}
		order by id
	`;
}

async function insertEntry(
	database: ISql,
	clock: Clock,
	jobId: number,
	kind: LedgerKind,
	entry: NewLedgerEntry,
): Promise<LedgerEntry | 'no such job'> {
	requireWholePositiveCents(entry.amountCents);
	const created = await database<LedgerEntry[]>`
		insert into ledger_entries (job_id, kind, amount_cents, memo, created_at)
		select
			id,
			${kind}::text,
			${entry.amountCents}::bigint,
			${entry.memo ?? null}::text,
			${clock.now()}::timestamptz
		from jobs
		where id = ${jobId}
		returning *
	`;
	return created.at(0) ?? 'no such job';
}

function requireWholePositiveCents(amountCents: number) {
	if (Number.isSafeInteger(amountCents) && amountCents > 0) return;
	throw new RangeError(
		`An amount must be a whole number of cents above zero, not ${amountCents}`,
	);
}

function daysAfter(date: Date, days: number): Date {
	const dayInMilliseconds = 24 * 60 * 60 * 1000;
	return new Date(date.getTime() + days * dayInMilliseconds);
}
