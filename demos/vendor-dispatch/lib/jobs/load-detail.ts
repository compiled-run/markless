import * as v from 'valibot';
import { trackCheck } from '../checks-out.ts';
import { IdText } from '../fields.ts';
import { JobDetail } from './jobs.ts';
import { reach, readJson } from '../read-json.ts';

export type LoadedJobDetail = JobDetail & { readonly loadedAt: Date };

export async function loadJobDetail(
	id: string,
	signal: AbortSignal,
): Promise<LoadedJobDetail | null> {
	const jobId = v.parse(IdText, id);
	if (import.meta.env.SSR) {
		const { findJobDetail } = await import('../../server/jobs/detail.ts');
		const { plainly } = await import('../../server/errors.ts');
		const detail = await plainly(() => findJobDetail(jobId));
		if (detail === null) return null;
		return { ...v.parse(JobDetail, detail), loadedAt: new Date() };
	}
	return await trackCheck('job', fetchJobDetail(jobId, signal));
}

async function fetchJobDetail(jobId: number, signal: AbortSignal): Promise<LoadedJobDetail | null> {
	const response = await reach(`/api/jobs/${jobId}`, { signal });
	if (response.status === 404) return null;
	return { ...(await readJson(response, JobDetail)), loadedAt: new Date() };
}
