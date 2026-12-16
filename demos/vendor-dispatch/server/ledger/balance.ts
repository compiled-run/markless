import type { ISql } from 'postgres';
import { sql } from '../db.ts';
import { NotFoundError } from '../errors.ts';

export async function balance(jobId: number, database: ISql = sql): Promise<number> {
	const rows = await database<{ balanceCents: number }[]>`
		select coalesce(sum(
			case ledger_entries.kind
				when 'invoice' then amount_cents
				when 'payment' then -amount_cents
				when 'refund' then amount_cents
			end
		), 0)::bigint as balance_cents
		from jobs
		left join ledger_entries on ledger_entries.job_id = jobs.id
		where jobs.id = ${jobId}
		group by jobs.id
	`;
	const row = rows.at(0);
	if (!row) throw new NotFoundError('No such job');
	return row.balanceCents;
}

export async function refundableCents(jobId: number, database: ISql): Promise<number> {
	const [row] = await database<{ refundableCents: number }[]>`
		select coalesce(sum(
			case kind
				when 'payment' then amount_cents
				when 'refund' then -amount_cents
				else 0
			end
		), 0)::bigint as refundable_cents
		from ledger_entries
		where job_id = ${jobId}
	`;
	return row.refundableCents;
}
