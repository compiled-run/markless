import type { JobDetail } from '../lib/jobs.ts';
import { getAssignment } from './assignments.ts';
import { listEvents } from './events.ts';
import { getJob } from './jobs.ts';
import { listQuotes } from './quotes.ts';

export async function getJobDetail(id: number): Promise<JobDetail> {
	const job = await getJob(id);
	const [quotes, events, assignment] = await Promise.all([
		listQuotes(id),
		listEvents(id),
		getAssignment(id),
	]);
	return { job, quotes, events, assignment };
}
