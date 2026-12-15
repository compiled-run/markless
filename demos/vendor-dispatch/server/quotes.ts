import type { ISql } from 'postgres';
import type { NewQuote, Quote, QuoteOffer } from '../lib/quotes.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, NotFoundError, violates } from './errors.ts';
import { getJob } from './jobs.ts';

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
