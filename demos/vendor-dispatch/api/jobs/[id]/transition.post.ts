import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Job, TransitionRequest } from '../../../lib/jobs/jobs.ts';
import { badRequest, readBody, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';
import { moveJob } from '../../../server/jobs/jobs.ts';

export default async function move({ params, request }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const input = await readBody(request, TransitionRequest);
		if (!input.success) return badRequest(input.issues);
		const { to, actor } = input.output;
		return reply(Job, await moveJob(target.output.id, to, actor, systemClock));
	});
}
