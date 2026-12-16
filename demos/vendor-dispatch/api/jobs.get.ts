import type { EndpointHttpContext } from '@markless/router';
import { JobList, ListJobsQuery } from '../lib/jobs/jobs.ts';
import { badRequest, readQuery, reply } from '../lib/validate.ts';
import { respond } from '../server/errors.ts';
import { listJobs } from '../server/jobs/jobs.ts';

export default async function list({ url }: EndpointHttpContext) {
	return await respond(async () => {
		const filters = readQuery(url, ListJobsQuery);
		if (!filters.success) return badRequest(filters.issues);
		return reply(JobList, await listJobs(filters.output));
	});
}
