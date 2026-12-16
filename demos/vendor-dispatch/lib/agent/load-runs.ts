import * as v from 'valibot';
import { trackCheck } from '../checks-out.ts';
import { IdText } from '../fields.ts';
import { getJson } from '../read-json.ts';
import { type AgentRunList, AgentRunList as AgentRunListSchema } from './runs.ts';

export async function loadAgentRuns(id: string, signal: AbortSignal): Promise<AgentRunList> {
	const jobId = v.parse(IdText, id);
	if (import.meta.env.SSR) {
		const { listAgentRuns } = await import('../../server/agent/reads.ts');
		const { plainly } = await import('../../server/errors.ts');
		return await plainly(() => listAgentRuns(jobId));
	}
	const path = `/api/jobs/${jobId}/agent-runs`;
	return await trackCheck('agent-runs', getJson(path, AgentRunListSchema, signal));
}
