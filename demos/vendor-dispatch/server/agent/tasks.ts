import type { ISql } from 'postgres';
import { agentFollowUp, dispatchAgent } from '../../lib/agent/runs.ts';
import { stateInWords } from '../../lib/jobs/states.ts';
import type { Task } from '../../lib/tasks/tasks.ts';
import { type Clock, daysFrom } from '../clock.ts';
import { sql } from '../db.ts';
import { ConflictError } from '../errors.ts';
import { getJob } from '../jobs/jobs.ts';

export const quotesBeforeAgentRuns = 2;

export const followUpDays = 2;

export async function requestAgentRun(jobId: number, clock: Clock): Promise<Task> {
	return await sql.begin(async (transaction) => {
		const job = await getJob(jobId, transaction);
		if (job.state !== 'quoting') {
			const state = stateInWords(job.state);
			throw new ConflictError(
				`Job ${jobId} is ${state}; the agent only decides quoting jobs`,
			);
		}
		const queued = await enqueueAgentRun(transaction, jobId, clock);
		if (queued) return queued;

		const pending = await pendingAgentRun(transaction, jobId);
		if (pending) return pending;
		throw new ConflictError(`An agent run for job ${jobId} has just finished. Try again.`);
	});
}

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

async function pendingAgentRun(database: ISql, jobId: number): Promise<Task | undefined> {
	const [pending] = await database<Task[]>`
		select *
		from tasks
		where type = ${dispatchAgent}
			and status = 'pending'
			and payload ->> 'jobId' = ${String(jobId)}
	`;
	return pending;
}
