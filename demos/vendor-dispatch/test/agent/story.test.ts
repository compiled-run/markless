import { expect, test } from 'vitest';
import { dispatchAgent } from '../../lib/agent/runs.ts';
import { listAgentProposals, listAgentRuns } from '../../server/agent/reads.ts';
import { agentTaskHandlers } from '../../server/agent/task-handlers.ts';
import { standInModel } from '../../server/agent/stand-in.ts';
import { approveQuote } from '../../server/quotes/approvals.ts';
import { testClock } from '../../server/clock.ts';
import { getJob } from '../../server/jobs/jobs.ts';
import { listTasks, runNext } from '../../server/tasks/queue.ts';
import { glazier, quoteFrom, quotingJob, unlicensedVendor } from '../fixtures/agent-job.ts';

test('the second quote queues the agent, the worker records a proposal, a person approves', async () => {
	const clock = testClock();
	const jobId = await quotingJob(clock);
	const clearView = await glazier('Clear view');
	const pane = await glazier('Pane');

	await quoteFrom(jobId, pane.id, 30_000, clock);
	expect(await listTasks('pending')).toEqual([]);
	const cheapest = await quoteFrom(jobId, clearView.id, 20_000, clock);
	expect(await listTasks('pending')).toMatchObject([{ type: dispatchAgent }]);

	const handlers = agentTaskHandlers(standInModel());
	expect(await runNext(handlers, clock)).toMatchObject({ type: dispatchAgent, status: 'done' });

	const { runs } = await listAgentRuns(jobId);
	expect(runs).toMatchObject([
		{
			decidedBy: 'model',
			guardrail: 'passed',
			decision: 'propose',
			quoteId: cheapest.id,
			stepCount: 3,
		},
	]);
	expect(runs[0].steps.map((step) => step.tool)).toEqual([
		'list_quotes',
		'vendor_history',
		'vendor_history',
	]);
	expect(await listAgentProposals()).toMatchObject({
		proposals: [{ jobId, quoteId: cheapest.id, decidedBy: 'model' }],
	});

	await approveQuote(cheapest.id, 'user:dispatcher', clock);
	expect((await getJob(jobId)).state).toBe('assigned');
	expect(await listAgentProposals()).toEqual({ proposals: [] });
});

test('an ineligible proposal is refused, the rule decides, and a person approves', async () => {
	const clock = testClock();
	const jobId = await quotingJob(clock);
	const ineligible = await quoteFrom(jobId, (await unlicensedVendor('Cheap')).id, 9_000, clock);
	const eligible = await quoteFrom(jobId, (await glazier('Clear view')).id, 20_000, clock);

	const misbehaving = standInModel({ kind: 'proposes-ineligible-vendor' });
	await runNext(agentTaskHandlers(misbehaving), clock);

	const [run] = (await listAgentRuns(jobId)).runs;
	expect(run).toMatchObject({
		decidedBy: 'fallback rule',
		guardrail: 'refused',
		refusal: `Quote ${ineligible.id} is from an ineligible vendor: vendor does not do glazing`,
		quoteId: eligible.id,
	});
	expect(await listAgentProposals()).toMatchObject({
		proposals: [{ jobId, quoteId: eligible.id, decidedBy: 'fallback rule', confidence: null }],
	});

	await approveQuote(eligible.id, 'user:dispatcher', clock);
	expect((await getJob(jobId)).state).toBe('assigned');
});
