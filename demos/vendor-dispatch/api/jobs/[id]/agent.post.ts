import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { AgentRun } from '../../../lib/quotes.ts';
import { badRequest, reply } from '../../../lib/validate.ts';
import { runAgent } from '../../../server/agent.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';

export default async function decide({ params }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		return reply(AgentRun, await runAgent(target.output.id, systemClock));
	});
}
