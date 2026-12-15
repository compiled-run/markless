import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Job, TransitionRequest } from '../../../lib/jobs.ts';
import { badRequest, readBody, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { errorResponse } from '../../../server/errors.ts';
import { moveJob } from '../../../server/jobs.ts';

export default async function move({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const input = await readBody(request, TransitionRequest);
	if (!input.success) return badRequest(input.issues);
	try {
		return reply(
			Job,
			await moveJob(target.output.id, input.output.to, input.output.actor, systemClock),
		);
	} catch (error) {
		return errorResponse(error);
	}
}
