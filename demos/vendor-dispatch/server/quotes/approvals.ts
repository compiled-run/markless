import type { TransactionSql } from 'postgres';
import { stateInWords } from '../../lib/jobs/states.ts';
import type { Job } from '../../lib/jobs/jobs.ts';
import type { Assignment, Quote } from '../../lib/quotes/quotes.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { ConflictError, violates } from '../errors.ts';
import { hasState, lockJob, transition } from '../jobs/jobs.ts';
import { getQuote } from './quotes.ts';

export async function approveQuote(
	quoteId: number,
	actor: string,
	clock: Clock,
): Promise<Assignment> {
	const quote = await getQuote(quoteId);
	return await sql.begin(async (transaction) => {
		const job = await lockAwaitingJob(transaction, quote.jobId);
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
	return await sql.begin(async (transaction) => {
		const job = await lockAwaitingJob(transaction, quote.jobId);
		const rejected = await settlePendingQuote(transaction, quote.id, 'rejected');
		if (job.proposedQuoteId === quote.id) {
			const evidence = { quoteId: quote.id, vendorId: quote.vendorId };
			await transition(transaction, job, 'quoting', actor, clock, evidence);
		}
		return rejected;
	});
}

async function lockAwaitingJob(
	transaction: TransactionSql,
	jobId: number,
): Promise<Job<'awaiting_approval'>> {
	const job = await lockJob(transaction, jobId);
	if (!hasState(job, 'awaiting_approval')) {
		const state = stateInWords(job.state);
		throw new ConflictError(`Job ${jobId} is ${state}, not awaiting approval`);
	}
	return job;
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
