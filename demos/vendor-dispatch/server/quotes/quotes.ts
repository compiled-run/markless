import type { ISql, TransactionSql } from 'postgres';
import { stateInWords } from '../../lib/jobs/states.ts';
import type { NewQuote, Quote, QuoteOffer } from '../../lib/quotes/quotes.ts';
import { enqueueAgentRun, quotesBeforeAgentRuns } from '../agent/tasks.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { ConflictError, NotFoundError, violates } from '../errors.ts';
import { lockJob } from '../jobs/jobs.ts';

export async function addQuote(jobId: number, quote: NewQuote, clock: Clock): Promise<Quote> {
	return await sql.begin(async (transaction) => {
		const job = await lockJob(transaction, jobId);
		if (job.state !== 'quoting') {
			const state = stateInWords(job.state);
			throw new ConflictError(`Job ${jobId} is ${state}, so it is not taking quotes`);
		}
		const added = await insertQuote(transaction, jobId, quote, clock);
		if ((await countQuotes(transaction, jobId)) === quotesBeforeAgentRuns) {
			await enqueueAgentRun(transaction, jobId, clock);
		}
		return added;
	});
}

export async function listQuotes(jobId: number): Promise<Quote[]> {
	return await sql<Quote[]>`
		select *
		from quotes
		where job_id = ${jobId}
		order by id
	`;
}

export async function listQuoteOffers(jobId: number, database: ISql = sql): Promise<QuoteOffer[]> {
	return await database<QuoteOffer[]>`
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
	const [quote] = await sql<Quote[]>`
		select *
		from quotes
		where id = ${id}
	`;
	if (!quote) throw new NotFoundError(`No quote ${id}`);
	return quote;
}

async function countQuotes(transaction: TransactionSql, jobId: number): Promise<number> {
	const [row] = await transaction<{ count: number }[]>`
		select count(*)::int as count
		from quotes
		where job_id = ${jobId}
	`;
	return row.count;
}

async function insertQuote(
	transaction: TransactionSql,
	jobId: number,
	quote: NewQuote,
	clock: Clock,
): Promise<Quote> {
	try {
		const [added] = await transaction<Quote[]>`
			insert into quotes (job_id, vendor_id, amount_cents, created_at)
			values (${jobId}, ${quote.vendorId}, ${quote.amountCents}, ${clock.now()})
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
