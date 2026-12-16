import { AgentTaskList } from '../../lib/agent-runs.ts';
import { reply } from '../../lib/validate.ts';
import { listAgentTasks } from '../../server/agent/agent-reads.ts';
import { respond } from '../../server/errors.ts';

export default async function list() {
	return await respond(async () => reply(AgentTaskList, await listAgentTasks()));
}
