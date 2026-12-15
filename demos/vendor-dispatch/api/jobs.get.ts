import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { JobList, ListJobsQuery } from '../lib/jobs.ts';
import { badRequest, reply } from '../lib/validate.ts';
import { listJobs } from '../server/jobs.ts';

export default async function list({ url }: EndpointHttpContext) {
	const filters = v.safeParse(ListJobsQuery, Object.fromEntries(url.searchParams));
	if (!filters.success) return badRequest(filters.issues);
	return reply(JobList, await listJobs(filters.output));
}
