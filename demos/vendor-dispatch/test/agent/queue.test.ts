import { expect, test } from 'vitest';
import { agentFollowUp, dispatchAgent } from '../../lib/agent/runs.ts';
import { agentTaskHandlers } from '../../server/agent/task-handlers.ts';
import { followUpDays, requestAgentRun } from '../../server/agent/tasks.ts';
import { standInModel } from '../../server/agent/stand-in.ts';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { ConflictError } from '../../server/errors.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { getJob, moveJob } from '../../server/jobs/jobs.ts';
import { listTasks, runNext } from '../../server/tasks/queue.ts';
import {
	glazier,
	jobWithThreeQuotes,
	quoteFrom,
	quotingJob,
	unlicensedVendor,
} from '../fixtures/agent-job.ts';

const handlers = agentTaskHandlers(standInModel());

test('asking twice for a run queues one task, and the worker runs it to a proposal', async () => {
	const clock = testClock();
	const { jobId, cheapest } = await jobWithThreeQuotes(clock);
	const first = await requestAgentRun(jobId, clock);
	const second = await requestAgentRun(jobId, clock);

	expect(second.id).toBe(first.id);
	expect(await runNext(handlers, clock)).toMatchObject({ id: first.id, status: 'done' });
	expect(await getJob(jobId)).toMatchObject({ proposedQuoteId: cheapest.id });
});

test('the second quote on a job queues an agent run; the third queues none', async () => {
	const clock = testClock();
	const jobId = await quotingJob(clock);
	await quoteFrom(jobId, (await glazier('First')).id, 20_000, clock);
	expect(await listTasks('pending')).toEqual([]);

	await quoteFrom(jobId, (await glazier('Second')).id, 25_000, clock);
	await quoteFrom(jobId, (await glazier('Third')).id, 30_000, clock);
	expect(await listTasks('pending')).toMatchObject([{ type: dispatchAgent, payload: { jobId } }]);
});

test('the database refuses a second pending agent run for the same job', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);
	await requestAgentRun(jobId, clock);

	await expect(sql`
		insert into tasks (type, run_at, payload, created_at)
		values (${dispatchAgent}, ${clock.now()}, ${sql.json({ jobId })}, ${clock.now()})
	`).rejects.toThrow('tasks_one_pending_agent_run_per_job');
});

test('a queued run for a job that stopped quoting records nothing and completes', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);
	const task = await requestAgentRun(jobId, clock);
	await moveJob(jobId, 'cancelled', 'user:ada', clock);

	expect(await runNext(handlers, clock)).toMatchObject({ id: task.id, status: 'done' });
	const kinds = (await listEvents(jobId)).map((event) => event.kind);
	expect(kinds).not.toContain('agent_decision');
});

test('only a quoting job can be queued for the agent', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);
	await moveJob(jobId, 'cancelled', 'user:ada', clock);

	await expect(requestAgentRun(jobId, clock)).rejects.toThrow(
		new ConflictError(`Job ${jobId} is cancelled; the agent only decides quoting jobs`),
	);
});

test('when the follow-up after "need more quotes" comes due, the agent runs again', async () => {
	const clock = testClock();
	const jobId = await quotingJob(clock);
	const vendor = await unlicensedVendor('Cheap');
	await quoteFrom(jobId, vendor.id, 10_000, clock);
	await requestAgentRun(jobId, clock);
	await runNext(handlers, clock);

	expect(await runNext(handlers, clock)).toBeUndefined();
	clock.advance(followUpDays);
	expect(await runNext(handlers, clock)).toMatchObject({ type: agentFollowUp, status: 'done' });
	expect(await listTasks('pending')).toMatchObject([{ type: dispatchAgent, payload: { jobId } }]);
});

test('a follow-up for a job that stopped quoting queues nothing', async () => {
	const clock = testClock();
	const jobId = await quotingJob(clock);
	await requestAgentRun(jobId, clock);
	await runNext(handlers, clock);
	await moveJob(jobId, 'cancelled', 'user:ada', clock);

	clock.advance(followUpDays);
	expect(await runNext(handlers, clock)).toMatchObject({ type: agentFollowUp, status: 'done' });
	expect(await listTasks('pending')).toEqual([]);
});
