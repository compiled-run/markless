import type { TransactionSql } from 'postgres';
import type { Assignment, Quote } from '../lib/quotes.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, violates } from './errors.ts';
import { getJob, hasState, transition } from './jobs.ts';
import { getQuote } from './quotes.ts';

export async function approveQuote(
	quoteId: number,
	actor: string,
	clock: Clock,
): Promise<Assignment> {
	const quote = await getQuote(quoteId);
	const job = await getJob(quote.jobId);
	if (!hasState(job, 'awaiting_approval')) {
		throw new ConflictError(`Job ${job.id} is ${job.state}, not awaiting approval`);
	}
	return await sql.begin(async (transaction) => {
		const assignment = await insertAssignment(transaction, quote, clock);
		await settlePendingQuote(transaction, quote.id, 'approved');
		await transaction`
			update quotes
			set status = 'rejected'
			where job_id = ${job.id} and status = 'pending'
		`;
		const evidence = { quoteId: quote.id, vendorId: quote.vendorId };
		await transition(transaction, job, 'assigned', actor, clock, evidence);
		return assignment;
	});
}

export async function rejectQuote(quoteId: number, actor: string, clock: Clock): Promise<Quote> {
	const quote = await getQuote(quoteId);
	const job = await getJob(quote.jobId);
	if (!hasState(job, 'awaiting_approval')) {
		throw new ConflictError(`Job ${job.id} is ${job.state}, not awaiting approval`);
	}
	return await sql.begin(async (transaction) => {
		const rejected = await settlePendingQuote(transaction, quote.id, 'rejected');
		const evidence = { quoteId: quote.id, vendorId: quote.vendorId };
		await transition(transaction, job, 'quoting', actor, clock, evidence);
		return rejected;
	});
}

async function insertAssignment(
	transaction: TransactionSql,
	quote: Quote,
	clock: Clock,
): Promise<Assignment> {
	try {
		const [assignment] = await transaction<Assignment[]>`
			insert into assignments (job_id, vendor_id, quote_id, created_at)
			values (${quote.jobId}, ${quote.vendorId}, ${quote.id}, ${clock.now()})
			returning *
		`;
		return assignment;
	} catch (error) {
		if (violates(error, 'assignments_one_live_per_job')) {
			throw new ConflictError(`Job ${quote.jobId} is already assigned`);
		}
		throw error;
	}
}

async function settlePendingQuote(
	transaction: TransactionSql,
	quoteId: number,
	status: 'approved' | 'rejected',
): Promise<Quote> {
	const [marked] = await transaction<Quote[]>`
		update quotes
		set status = ${status}
		where id = ${quoteId} and status = 'pending'
		returning *
	`;
	if (!marked) throw new ConflictError(`Quote ${quoteId} is no longer pending`);
	return marked;
}
