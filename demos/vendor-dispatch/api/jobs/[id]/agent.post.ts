import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { AgentRunQueued } from '../../../lib/agent-runs.ts';
import { IdParams } from '../../../lib/fields.ts';
import { badRequest, reply } from '../../../lib/validate.ts';
import { requestAgentRun } from '../../../server/agent/agent-tasks.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';

export default async function queueAgentRun({ params }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const task = await requestAgentRun(target.output.id, systemClock);
		return reply(AgentRunQueued, { taskId: task.id }, 202);
	});
}
