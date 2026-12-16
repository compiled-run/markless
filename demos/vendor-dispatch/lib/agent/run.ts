import { type AgentRun, AgentRun as AgentRunSchema } from '../quotes/quotes.ts';
import { reach, readJson } from '../read-json.ts';

export function agentPath(jobId: number): string {
	return `/api/jobs/${jobId}/agent`;
}

export async function runAgent(jobId: number): Promise<AgentRun> {
	const response = await reach(agentPath(jobId), { method: 'POST' });
	return await readJson(response, AgentRunSchema);
}
