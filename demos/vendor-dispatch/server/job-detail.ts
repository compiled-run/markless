import { listEvents } from './events.ts';
import { getJob } from './jobs.ts';
import { getAssignment, listQuotes } from './quotes.ts';

export async function getJobDetail(id: number) {
	const job = await getJob(id);
	const [quotes, events, assignment] = await Promise.all([listQuotes(id), listEvents(id), getAssignment(id)]);
	return { job, quotes, events, assignment };
}
