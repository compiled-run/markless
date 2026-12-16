import type { EndpointHttpContext } from '@markless/router';
import { CreateJobRequest, Job } from '../lib/jobs/jobs.ts';
import { badRequest, readBody, reply } from '../lib/validate.ts';
import { systemClock } from '../server/clock.ts';
import { respond } from '../server/errors.ts';
import { createJob } from '../server/jobs/jobs.ts';

export default async function create({ request }: EndpointHttpContext) {
	return await respond(async () => {
		const input = await readBody(request, CreateJobRequest);
		if (!input.success) return badRequest(input.issues);
		return reply(Job, await createJob(input.output, systemClock), 201);
	});
}
