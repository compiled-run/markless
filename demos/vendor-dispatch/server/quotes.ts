import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import { ConflictError, NotFoundError } from './errors.ts';
import { getJob } from './jobs.ts';

export type QuoteStatus = 'pending' | 'approved' | 'rejected';

export type Quote = {
	id: number;
	jobId: number;
	vendorId: number;
	amountCents: number;
	status: QuoteStatus;
	createdAt: Date;
};

export type NewQuote = { vendorId: number; amountCents: number };

export async function addQuote(jobId: number, quote: NewQuote, clock: Clock): Promise<Quote> {
	const [added] = await sql<Quote[]>`
		insert into quotes (job_id, vendor_id, amount_cents, created_at)
		select id, ${quote.vendorId}, ${quote.amountCents}, ${clock.now()}
		from jobs where id = ${jobId} and state = 'quoting'
		returning *
	`.catch((error) => {
		if (error.constraint_name === 'quotes_vendor_id_fkey') throw new NotFoundError(`No vendor ${quote.vendorId}`);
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
