import { trackCheck } from '../checks-out.ts';
import { getJson } from '../read-json.ts';
import {
	type AgentProposal,
	AgentProposalList,
	type AgentTaskList,
	AgentTaskList as AgentTaskListSchema,
} from './runs.ts';

export type AgentWork = AgentTaskList & {
	readonly proposals: AgentProposal[];
	readonly loadedAt: Date;
};

export async function loadAgentWork(signal: AbortSignal): Promise<AgentWork> {
	if (import.meta.env.SSR) {
		const { listAgentProposals, listAgentTasks } = await import('../../server/agent/reads.ts');
		const { plainly } = await import('../../server/errors.ts');
		const [{ proposals }, tasks] = await plainly(() =>
			Promise.all([listAgentProposals(), listAgentTasks()]),
		);
		return { ...tasks, proposals, loadedAt: new Date() };
	}
	const [{ proposals }, tasks] = await trackCheck(
		'agent',
		Promise.all([
			getJson('/api/agent/proposals', AgentProposalList, signal),
			getJson('/api/agent/tasks', AgentTaskListSchema, signal),
		]),
	);
	return { ...tasks, proposals, loadedAt: new Date() };
}
