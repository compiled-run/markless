import * as v from 'valibot';
import { IdText } from './fields.ts';
import { JobDetail } from './jobs.ts';
import { reach, readJson } from './read-json.ts';

export async function loadJobDetail(id: string, signal: AbortSignal): Promise<JobDetail | null> {
	const jobId = v.parse(IdText, id);
	if (import.meta.env.SSR) {
		const { findJobDetail } = await import('../server/job-detail.ts');
		const { plainly } = await import('../server/errors.ts');
		const detail = await plainly(() => findJobDetail(jobId));
		if (detail === null) return null;
		return v.parse(JobDetail, detail);
	}
	const response = await reach(`/api/jobs/${jobId}`, { signal });
	if (response.status === 404) return null;
	return await readJson(response, JobDetail);
}
