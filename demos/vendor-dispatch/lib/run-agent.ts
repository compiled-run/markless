import { type Decision, Decision as DecisionSchema } from './quotes.ts';
import { readJson } from './read-json.ts';

export function agentPath(jobId: number): string {
	return `/api/jobs/${jobId}/agent`;
}

export async function runAgent(jobId: number): Promise<Decision> {
	const response = await fetch(agentPath(jobId), { method: 'POST' }).catch(() => {
		throw new Error('the server could not be reached');
	});
	return await readJson(response, DecisionSchema);
}
