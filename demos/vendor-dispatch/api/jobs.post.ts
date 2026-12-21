import type { EndpointHttpContext } from '@markless/router';
import { CreateJobRequest, Job } from '../lib/jobs.ts';
import { badRequest, readBody, reply } from '../lib/validate.ts';
import { systemClock } from '../server/clock.ts';
import { errorResponse } from '../server/errors.ts';
import { createJob } from '../server/jobs.ts';

export default async function create({ request }: EndpointHttpContext) {
	const input = await readBody(request, CreateJobRequest);
	if (!input.success) return badRequest(input.issues);
	try {
		return reply(Job, await createJob(input.output, systemClock), 201);
	} catch (error) {
		return errorResponse(error);
	}
}
