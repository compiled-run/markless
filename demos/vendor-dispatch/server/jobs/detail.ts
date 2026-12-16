import type { JobDetail } from '../../lib/jobs/jobs.ts';
import { getAssignment } from '../quotes/assignments.ts';
import { sql } from '../db.ts';
import { NotFoundError } from '../errors.ts';
import { listEventPage } from './events.ts';
import { getJob } from './jobs.ts';
import { listQuoteOffers } from '../quotes/quotes.ts';
import { getSite } from '../sites.ts';

const recentEvents = 50;

export async function getJobDetail(id: number): Promise<JobDetail> {
	return await sql.begin('isolation level repeatable read read only', async (snapshot) => {
		const job = await getJob(id, snapshot);
		const site = await getSite(job.siteId, snapshot);
		const quotes = await listQuoteOffers(id, snapshot);
		const recent = await listEventPage(id, { limit: recentEvents }, snapshot);
		const assignment = await getAssignment(id, snapshot);

		const { events, nextBefore: olderEventsBefore } = recent;
		return { job, site, quotes, events, olderEventsBefore, assignment };
	});
}

export async function findJobDetail(id: number): Promise<JobDetail | null> {
	try {
		return await getJobDetail(id);
	} catch (error) {
		if (error instanceof NotFoundError) return null;
		throw error;
	}
}
