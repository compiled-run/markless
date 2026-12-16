import { AgentRunQueued } from './runs.ts';
import { reach, readJson } from '../read-json.ts';
import { TaskRun } from '../tasks/tasks.ts';

export function agentPath(jobId: number): string {
	return `/api/jobs/${jobId}/agent`;
}

export async function askAgent(jobId: number): Promise<number> {
	const response = await reach(agentPath(jobId), { method: 'POST' });
	const queued = await readJson(response, AgentRunQueued);
	return queued.taskId;
}

export async function runQueuedTask(): Promise<string> {
	const response = await reach('/api/tasks/run', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
	});
	const { ran } = await readJson(response, TaskRun);
	if (ran === null) return 'Nothing was due, so no task ran.';
	return `Ran task ${ran.id}.`;
}
