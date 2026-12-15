import type { ISql } from 'postgres';
import type { LedgerEntry, LedgerKind, NewLedgerEntry } from '../lib/ledger.ts';
import { followUpUnpaidInvoice } from '../lib/tasks.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { enqueue } from './queue.ts';

export const invoiceFollowUpDays = 14;

const dayInMilliseconds = 24 * 60 * 60 * 1000;

export async function recordInvoice(
	clock: Clock,
	jobId: number,
	invoice: NewLedgerEntry,
): Promise<LedgerEntry | 'no such job'> {
	requireWholePositiveCents(invoice.amountCents);
	return await sql.begin(async (transaction) => {
		const created = await insertEntry(transaction, clock, jobId, 'invoice', invoice);
		if (created === 'no such job') return created;
		const followUpAt = new Date(clock.now().getTime() + invoiceFollowUpDays * dayInMilliseconds);
		await enqueue(clock, followUpUnpaidInvoice, followUpAt, { jobId, invoiceId: created.id }, transaction);
		return created;
	});
}

export async function recordPayment(clock: Clock, jobId: number, payment: NewLedgerEntry) {
	return await insertEntry(sql, clock, jobId, 'payment', payment);
}

export async function recordRefund(
	clock: Clock,
	jobId: number,
	refund: NewLedgerEntry,
): Promise<LedgerEntry | 'no such job' | 'refund exceeds payments'> {
	requireWholePositiveCents(refund.amountCents);
	return await sql.begin(async (transaction) => {
		const [job] = await transaction`select id from jobs where id = ${jobId} for update`;
		if (!job) return 'no such job';
		const [{ refundableCents }] = await transaction<{ refundableCents: number }[]>`
			select coalesce(sum(case kind when 'payment' then amount_cents when 'refund' then -amount_cents else 0 end), 0)::bigint
			       as refundable_cents
			from ledger_entries
			where job_id = ${jobId}
		`;
		if (refund.amountCents > refundableCents) return 'refund exceeds payments';
		return await insertEntry(transaction, clock, jobId, 'refund', refund);
	});
}

export async function balance(jobId: number, database: ISql = sql): Promise<number | 'no such job'> {
	const [row] = await database<{ balanceCents: number }[]>`
		select coalesce(sum(case ledger_entries.kind
		                      when 'invoice' then amount_cents
		                      when 'payment' then -amount_cents
		                      when 'refund' then amount_cents
		                    end), 0)::bigint as balance_cents
		from jobs
		left join ledger_entries on ledger_entries.job_id = jobs.id
		where jobs.id = ${jobId}
		group by jobs.id
	`;
	return row ? row.balanceCents : 'no such job';
}

export async function listEntries(jobId: number): Promise<LedgerEntry[] | 'no such job'> {
	const [job] = await sql`select id from jobs where id = ${jobId}`;
	if (!job) return 'no such job';
	return await sql<LedgerEntry[]>`select * from ledger_entries where job_id = ${jobId} order by id`;
}

async function insertEntry(
	database: ISql,
	clock: Clock,
	jobId: number,
	kind: LedgerKind,
	entry: NewLedgerEntry,
): Promise<LedgerEntry | 'no such job'> {
	requireWholePositiveCents(entry.amountCents);
	const [created] = await database<LedgerEntry[]>`
		insert into ledger_entries (job_id, kind, amount_cents, memo, created_at)
		select id, ${kind}::text, ${entry.amountCents}::bigint, ${entry.memo ?? null}::text, ${clock.now()}::timestamptz
		from jobs
		where id = ${jobId}
		returning *
	`;
	return created ?? 'no such job';
}

function requireWholePositiveCents(amountCents: number) {
	if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
		throw new RangeError(`An amount must be a whole number of cents above zero, not ${amountCents}`);
	}
}
