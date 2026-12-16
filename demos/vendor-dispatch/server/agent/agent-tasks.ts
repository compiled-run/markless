import type { ISql } from 'postgres';
import { agentFollowUp, dispatchAgent } from '../../lib/agent-runs.ts';
import type { Task } from '../../lib/tasks.ts';
import { type Clock, daysFrom } from '../clock.ts';

export const quotesBeforeAgentRuns = 2;

export const followUpDays = 2;

export async function enqueueAgentRun(
	database: ISql,
	jobId: number,
	clock: Clock,
): Promise<Task | undefined> {
	const [queued] = await database<Task[]>`
		insert into tasks (type, run_at, payload, created_at)
		values (${dispatchAgent}, ${clock.now()}, ${database.json({ jobId })}, ${clock.now()})
		on conflict do nothing
		returning *
	`;
	return queued;
}

export async function pendingAgentRun(database: ISql, jobId: number): Promise<Task | undefined> {
	const [pending] = await database<Task[]>`
		select *
		from tasks
		where type = ${dispatchAgent}
			and status = 'pending'
			and payload ->> 'jobId' = ${String(jobId)}
	`;
	return pending;
}

export async function scheduleFollowUp(database: ISql, jobId: number, clock: Clock) {
	await database`
		insert into tasks (type, run_at, payload, created_at)
		values (
			${agentFollowUp},
			${daysFrom(clock, followUpDays)},
			${database.json({ jobId })},
			${clock.now()}
		)
	`;
}
