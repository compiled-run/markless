import type { TransactionSql } from 'postgres';
import type { NewQuote, QuoteOffer } from '../lib/quotes.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, NotFoundError } from './errors.ts';
import { getJob, hasState, transition } from './jobs.ts';

export type QuoteStatus = 'pending' | 'approved' | 'rejected';

export type Quote = {
	id: number;
	jobId: number;
	vendorId: number;
	amountCents: number;
	status: QuoteStatus;
	createdAt: Date;
};

export type Assignment = {
	id: number;
	jobId: number;
	vendorId: number;
	quoteId: number;
	createdAt: Date;
};

export async function addQuote(jobId: number, quote: NewQuote, clock: Clock): Promise<Quote> {
	const [added] = await sql<Quote[]>`
		insert into quotes (job_id, vendor_id, amount_cents, created_at)
		select id, ${quote.vendorId}, ${quote.amountCents}, ${clock.now()}
		from jobs where id = ${jobId} and state = 'quoting'
		returning *
	`.catch((error) => {
		if (error.constraint_name === 'quotes_vendor_id_fkey')
			throw new NotFoundError(`No vendor ${quote.vendorId}`);
		if (error.constraint_name === 'quotes_job_id_vendor_id_key') {
			throw new ConflictError(`Vendor ${quote.vendorId} has already quoted for job ${jobId}`);
		}
		throw error;
	});
	if (added) return added;
	const job = await getJob(jobId);
	throw new ConflictError(`Job ${jobId} is ${job.state}, so it is not taking quotes`);
}

export async function listQuotes(jobId: number): Promise<Quote[]> {
	return await sql<Quote[]>`select * from quotes where job_id = ${jobId} order by id`;
}

export async function listQuoteOffers(jobId: number): Promise<QuoteOffer[]> {
	return await sql<QuoteOffer[]>`
		select
			quotes.*,
			vendors.name as vendor_name,
			great_circle_km(sites.lat, sites.lng, vendors.lat, vendors.lng) as distance_km
		from quotes
		join vendors on vendors.id = quotes.vendor_id
		join jobs on jobs.id = quotes.job_id
		join sites on sites.id = jobs.site_id
		where quotes.job_id = ${jobId}
		order by quotes.id
	`;
}

export async function getQuote(id: number): Promise<Quote> {
	const [quote] = await sql<Quote[]>`select * from quotes where id = ${id}`;
	if (!quote) throw new NotFoundError(`No quote ${id}`);
	return quote;
}

export async function getAssignment(jobId: number): Promise<Assignment | null> {
	const [assignment] = await sql<Assignment[]>`select * from assignments where job_id = ${jobId}`;
	return assignment ?? null;
}

export async function approveQuote(
	quoteId: number,
	actor: string,
	clock: Clock,
): Promise<Assignment> {
	const quote = await getQuote(quoteId);
	const job = await getJob(quote.jobId);
	if (!hasState(job, 'awaiting_approval'))
		throw new ConflictError(`Job ${job.id} is ${job.state}, not awaiting approval`);
	return await sql.begin(async (transaction) => {
		const [assignment] = await transaction<Assignment[]>`
			insert into assignments (job_id, vendor_id, quote_id, created_at)
			values (${job.id}, ${quote.vendorId}, ${quote.id}, ${clock.now()})
			returning *
		`.catch((error) => {
			if (error.constraint_name === 'assignments_job_id_key')
				throw new ConflictError(`Job ${job.id} is already assigned`);
			throw error;
		});
		await settlePendingQuote(transaction, quote.id, 'approved');
		await transaction`update quotes set status = 'rejected' where job_id = ${job.id} and status = 'pending'`;
		await transition(transaction, job, 'assigned', actor, clock, {
			quoteId: quote.id,
			vendorId: quote.vendorId,
		});
		return assignment;
	});
}

export async function rejectQuote(quoteId: number, actor: string, clock: Clock): Promise<Quote> {
	const quote = await getQuote(quoteId);
	const job = await getJob(quote.jobId);
	if (!hasState(job, 'awaiting_approval'))
		throw new ConflictError(`Job ${job.id} is ${job.state}, not awaiting approval`);
	return await sql.begin(async (transaction) => {
		const rejected = await settlePendingQuote(transaction, quote.id, 'rejected');
		await transition(transaction, job, 'quoting', actor, clock, {
			quoteId: quote.id,
			vendorId: quote.vendorId,
		});
		return rejected;
	});
}

async function settlePendingQuote(
	transaction: TransactionSql,
	quoteId: number,
	status: 'approved' | 'rejected',
) {
	const [marked] = await transaction<Quote[]>`
		update quotes set status = ${status} where id = ${quoteId} and status = 'pending' returning *
	`;
	if (!marked) throw new ConflictError(`Quote ${quoteId} is no longer pending`);
	return marked;
}
