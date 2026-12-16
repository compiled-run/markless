import type { ISql } from 'postgres';
import type { LedgerEntry, LedgerKind, NewLedgerEntry } from '../../lib/ledger/ledger.ts';
import { followUpUnpaidInvoice } from '../../lib/tasks/tasks.ts';
import { refundableCents } from './balance.ts';
import { type Clock, daysFrom } from '../clock.ts';
import { sql } from '../db.ts';
import { ConflictError, NotFoundError } from '../errors.ts';
import { enqueue } from '../tasks/queue.ts';

export const invoiceFollowUpDays = 14;

export async function recordInvoice(
	jobId: number,
	invoice: NewLedgerEntry,
	clock: Clock,
): Promise<LedgerEntry> {
	requireWholePositiveCents(invoice.amountCents);
	return await sql.begin(async (transaction) => {
		const created = await insertEntry(jobId, 'invoice', invoice, clock, transaction);

		const followUpAt = daysFrom(clock, invoiceFollowUpDays);
		const payload = { jobId, invoiceId: created.id };
		await enqueue(followUpUnpaidInvoice, followUpAt, payload, clock, transaction);
		return created;
	});
}

export async function recordPayment(
	jobId: number,
	payment: NewLedgerEntry,
	clock: Clock,
): Promise<LedgerEntry> {
	return await insertEntry(jobId, 'payment', payment, clock);
}

export async function recordRefund(
	jobId: number,
	refund: NewLedgerEntry,
	clock: Clock,
): Promise<LedgerEntry> {
	requireWholePositiveCents(refund.amountCents);
	return await sql.begin(async (transaction) => {
		const jobs = await transaction<{ id: number }[]>`
			select id
			from jobs
			where id = ${jobId}
			for update
		`;
		if (jobs.length === 0) throw new NotFoundError('No such job');

		const refundable = await refundableCents(jobId, transaction);
		if (refund.amountCents > refundable) {
			throw new ConflictError('The refund is larger than what has been paid');
		}
		return await insertEntry(jobId, 'refund', refund, clock, transaction);
	});
}

export async function listEntries(jobId: number): Promise<LedgerEntry[]> {
	const jobs = await sql<{ id: number }[]>`
		select id
		from jobs
		where id = ${jobId}
	`;
	if (jobs.length === 0) throw new NotFoundError('No such job');

	return await sql<LedgerEntry[]>`
		select *
		from ledger_entries
		where job_id = ${jobId}
		order by id
	`;
}

async function insertEntry(
	jobId: number,
	kind: LedgerKind,
	entry: NewLedgerEntry,
	clock: Clock,
	database: ISql = sql,
): Promise<LedgerEntry> {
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
	const inserted = created.at(0);
	if (!inserted) throw new NotFoundError('No such job');
	return inserted;
}

function requireWholePositiveCents(amountCents: number) {
	if (Number.isSafeInteger(amountCents) && amountCents > 0) return;
	throw new RangeError(
		`An amount must be a whole number of cents above zero, not ${amountCents}`,
	);
}
