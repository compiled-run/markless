import * as v from 'valibot';
import { JobList, ListJobsQuery } from './jobs.ts';
import { getJson } from './read-json.ts';

export async function loadJobs(filters: string, signal: AbortSignal): Promise<JobList> {
	if (import.meta.env.SSR) {
		const { listJobs } = await import('../server/jobs.ts');
		const { plainly } = await import('../server/errors.ts');
		const query = v.parse(ListJobsQuery, Object.fromEntries(new URLSearchParams(filters)));
		return v.parse(JobList, await plainly(() => listJobs(query)));
	}
	return await getJson(`/api/jobs?${filters}`, JobList, signal);
}
