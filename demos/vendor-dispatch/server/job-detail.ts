import type { JobDetail } from '../lib/jobs.ts';
import { getAssignment } from './assignments.ts';
import { NotFoundError } from './errors.ts';
import { listEventPage } from './events.ts';
import { getJob } from './jobs.ts';
import { listQuoteOffers } from './quotes.ts';
import { getSite } from './sites.ts';

const recentEvents = 50;

export async function getJobDetail(id: number): Promise<JobDetail> {
	const job = await getJob(id);
	const [site, quotes, recent, assignment] = await Promise.all([
		getSite(job.siteId),
		listQuoteOffers(id),
		listEventPage(id, { limit: recentEvents }),
		getAssignment(id),
	]);
	const { events, nextBefore: olderEventsBefore } = recent;
	return { job, site, quotes, events, olderEventsBefore, assignment };
}

export async function findJobDetail(id: number): Promise<JobDetail | null> {
	try {
		return await getJobDetail(id);
	} catch (error) {
		if (error instanceof NotFoundError) return null;
		throw error;
	}
}
