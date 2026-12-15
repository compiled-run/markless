import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Decision } from '../../../lib/quotes.ts';
import { badRequest, replyOrGoBack } from '../../../lib/validate.ts';
import { runAgent } from '../../../server/agent.ts';
import { systemClock } from '../../../server/clock.ts';
import { errorResponse } from '../../../server/errors.ts';

export default async function decide({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	try {
		return replyOrGoBack(request, Decision, await runAgent(target.output.id, systemClock));
	} catch (error) {
		return errorResponse(error);
	}
}
