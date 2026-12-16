import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { AgentRunList } from '../../../lib/agent-runs.ts';
import { IdParams } from '../../../lib/fields.ts';
import { badRequest, reply } from '../../../lib/validate.ts';
import { listAgentRuns } from '../../../server/agent/agent-reads.ts';
import { respond } from '../../../server/errors.ts';

export default async function list({ params }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		return reply(AgentRunList, await listAgentRuns(target.output.id));
	});
}
