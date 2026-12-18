import type { EndpointHttpContext } from '@markless/router';
import { JobList, ListJobsQuery } from '../lib/jobs.ts';
import { badRequest, readQuery, reply } from '../lib/validate.ts';
import { listJobs } from '../server/jobs.ts';

export default async function list({ url }: EndpointHttpContext) {
	const filters = readQuery(url, ListJobsQuery);
	if (!filters.success) return badRequest(filters.issues);
	return reply(JobList, await listJobs(filters.output));
}
