import type { JobDetail } from '../lib/jobs.ts';
import { getAssignment } from './assignments.ts';
import { NotFoundError } from './errors.ts';
import { listEvents } from './events.ts';
import { getJob } from './jobs.ts';
import { listQuoteOffers } from './quotes.ts';
import { getSite } from './sites.ts';

export async function getJobDetail(id: number): Promise<JobDetail> {
	const job = await getJob(id);
	const [site, quotes, events, assignment] = await Promise.all([
		getSite(job.siteId),
		listQuoteOffers(id),
		listEvents(id),
		getAssignment(id),
	]);
	return { job, site, quotes, events, assignment };
}

export async function findJobDetail(id: number): Promise<JobDetail | null> {
	try {
		return await getJobDetail(id);
	} catch (error) {
		if (error instanceof NotFoundError) return null;
		throw error;
	}
}
