import { expect, test } from 'vitest';
import listProposals from '../../api/agent/proposals.get.ts';
import listAgentTasks from '../../api/agent/tasks.get.ts';
import listAgentRuns from '../../api/jobs/[id]/agent-runs.get.ts';
import { dispatchAgent } from '../../lib/agent/runs.ts';
import { requestAgentRun } from '../../server/agent/tasks.ts';
import { runDispatchAgent } from '../../server/agent/run.ts';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { jobWithThreeQuotes, standIn } from '../fixtures/agent-job.ts';
import { apiContext } from '../support/api.ts';

async function get(handler: typeof listAgentRuns, params: { id: string }) {
	const request = new Request('http://localhost/');
	const response = await handler(apiContext(request, params));
	return { status: response.status, body: await response.json() };
}

test('GET /api/jobs/:id/agent-runs lists the runs with their steps, newest first', async () => {
	const clock = testClock();
	const { jobId, cheapest } = await jobWithThreeQuotes(clock);
	await runDispatchAgent(jobId, standIn(clock));

	const answer = await get(listAgentRuns, { id: String(jobId) });

	expect(answer.status).toBe(200);
	expect(answer.body.runs).toHaveLength(1);
	expect(answer.body.runs[0]).toMatchObject({
		model: 'stand-in',
		decision: 'propose',
		quoteId: cheapest.id,
		stepCount: 3,
		recordedAt: clock.now().toISOString(),
	});
	expect(answer.body.runs[0].steps).toHaveLength(3);
	expect((await get(listAgentRuns, { id: '999999' })).status).toBe(404);
	expect((await get(listAgentRuns, { id: 'x' })).status).toBe(400);
});

test('GET /api/agent/proposals lists the jobs whose proposal waits for a person', async () => {
	const clock = testClock();
	const { jobId, cheapest } = await jobWithThreeQuotes(clock);
	await jobWithThreeQuotes(clock);
	await runDispatchAgent(jobId, standIn(clock));

	const answer = await listProposals();

	expect(await answer.json()).toEqual({
		proposals: [
			{
				jobId,
				title: 'Cracked window',
				siteName: 'Depot',
				quoteId: cheapest.id,
				vendorName: 'Clear view',
				amountCents: 20_000,
				reason: 'Clear view is the cheapest eligible quote at £200.00',
				confidence: 0.8,
				decidedBy: 'model',
				proposedAt: clock.now().toISOString(),
			},
		],
	});
});

test('GET /api/agent/tasks lists pending and failed agent tasks', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);
	const pending = await requestAgentRun(jobId, clock);
	const [failed] = await sql<{ id: number }[]>`
		insert into tasks (type, run_at, payload, status, attempts, last_error, created_at)
		values (
			${dispatchAgent},
			${clock.now()},
			${sql.json({ jobId: 999 })},
			'failed',
			3,
			'No job 999',
			${clock.now()}
		)
		returning id
	`;

	const answer = await (await listAgentTasks()).json();

	expect(answer.pending).toMatchObject([{ id: pending.id, type: dispatchAgent }]);
	expect(answer.failed).toMatchObject([{ id: failed.id, lastError: 'No job 999' }]);
});
