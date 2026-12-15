import type { TransactionSql } from 'postgres';
import type { Assignment, NewQuote, Quote } from '../lib/quotes.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, NotFoundError, violates } from './errors.ts';
import { getJob, hasState, transition } from './jobs.ts';

export async function addQuote(jobId: number, quote: NewQuote, clock: Clock): Promise<Quote> {
	const added = await insertQuote(jobId, quote, clock);
	if (added) return added;

	const job = await getJob(jobId);
	throw new ConflictError(`Job ${jobId} is ${job.state}, so it is not taking quotes`);
}

export async function listQuotes(jobId: number): Promise<Quote[]> {
	return await sql<Quote[]>`
		select *
		from quotes
		where job_id = ${jobId}
		order by id
	`;
}

export async function getQuote(id: number): Promise<Quote> {
	const [quote] = await sql<Quote[]>`
		select *
		from quotes
		where id = ${id}
	`;
	if (!quote) throw new NotFoundError(`No quote ${id}`);
	return quote;
}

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

async function insertQuote(
	jobId: number,
	quote: NewQuote,
	clock: Clock,
): Promise<Quote | undefined> {
	try {
		const [added] = await sql<Quote[]>`
			insert into quotes (job_id, vendor_id, amount_cents, created_at)
			select id, ${quote.vendorId}, ${quote.amountCents}, ${clock.now()}
			from jobs
			where id = ${jobId} and state = 'quoting'
			returning *
		`;
		return added;
	} catch (error) {
		if (violates(error, 'quotes_vendor_id_fkey')) {
			throw new NotFoundError(`No vendor ${quote.vendorId}`);
		}
		if (violates(error, 'quotes_job_id_vendor_id_key')) {
			throw new ConflictError(`Vendor ${quote.vendorId} has already quoted for job ${jobId}`);
		}
		throw error;
	}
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
		if (violates(error, 'assignments_job_id_key')) {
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
