import * as v from 'valibot';
import { AgentTaskPayload, agentFollowUp, dispatchAgent } from '../../lib/agent/runs.ts';
import { getJob } from '../jobs/jobs.ts';
import type { TaskHandlers } from '../tasks/queue.ts';
import { enqueueAgentRun } from './tasks.ts';
import type { Model } from './model.ts';
import { runDispatchAgent } from './run.ts';
import { dispatchTools } from './tools/dispatch-tools.ts';

export function agentTaskHandlers(model: Model): TaskHandlers {
	return {
		// The run opens its own short transactions, so no job lock is held while the model thinks.
		[dispatchAgent]: async (_transaction, task, clock) => {
			const { jobId } = v.parse(AgentTaskPayload, task.payload);
			await runDispatchAgent(jobId, { model, clock, tools: dispatchTools });
		},
		[agentFollowUp]: async (transaction, task, clock) => {
			const { jobId } = v.parse(AgentTaskPayload, task.payload);
			const job = await getJob(jobId, transaction);
			if (job.state === 'quoting') await enqueueAgentRun(transaction, jobId, clock);
		},
	};
}
