import type { ISql } from 'postgres';
import jobBalance from './balance/job-balance.sql';
import selectRefundableCents from './balance/refundable-cents.sql';
import { sql } from './db.ts';
import { NotFoundError } from './errors.ts';

export async function balance(jobId: number, database: ISql = sql): Promise<number> {
	const row = await jobBalance.run(database, { jobId });
	if (!row) throw new NotFoundError('No such job');
	return Number(row.balance_cents);
}

export async function refundableCents(jobId: number, database: ISql): Promise<number> {
	const row = await selectRefundableCents.run(database, { jobId });
	return Number(row.refundable_cents);
}
