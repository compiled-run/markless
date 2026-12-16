import * as v from 'valibot';
import { trackCheck } from '../checks-out.ts';
import { JobList, ListJobsQuery } from './jobs.ts';
import { getJson } from '../read-json.ts';

export type LoadedJobs = JobList & { readonly loadedAt: Date };

export async function loadJobs(query: string, signal: AbortSignal): Promise<LoadedJobs> {
	if (import.meta.env.SSR) {
		const { listJobs } = await import('../../server/jobs/jobs.ts');
		const { plainly } = await import('../../server/errors.ts');
		const filters = v.parse(ListJobsQuery, Object.fromEntries(new URLSearchParams(query)));
		const list = v.parse(JobList, await plainly(() => listJobs(filters)));
		return { ...list, loadedAt: new Date() };
	}
	const list = await trackCheck('jobs', getJson(`/api/jobs?${query}`, JobList, signal));
	return { ...list, loadedAt: new Date() };
}
