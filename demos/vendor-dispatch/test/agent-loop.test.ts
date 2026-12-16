import { expect, test } from 'vitest';
import { agentFollowUp } from '../lib/agent-runs.ts';
import { runDispatchAgent } from '../server/agent/run.ts';
import { daysFrom, testClock } from '../server/clock.ts';
import { listEvents } from '../server/events.ts';
import { getJob, moveJob } from '../server/jobs.ts';
import {
	jobWithThreeQuotes,
	pendingFollowUps,
	quoteFrom,
	quotingJob,
	standIn,
	unlicensedVendor,
} from './fixtures/agent-job.ts';

test('the stand-in reads the quotes, then the shortlisted vendors, then proposes the cheapest eligible quote', async () => {
	const clock = testClock();
	const { jobId, cheapest, clearView, pane } = await jobWithThreeQuotes(clock);

	const outcome = await runDispatchAgent(jobId, standIn(clock));

	expect(outcome).toMatchObject({
		kind: 'recorded',
		final: { decision: 'propose', quoteId: cheapest.id },
	});
	expect(await getJob(jobId)).toMatchObject({
		state: 'awaiting_approval',
		proposedQuoteId: cheapest.id,
	});

	const decision = (await listEvents(jobId)).find((event) => event.kind === 'agent_decision');
	expect(decision?.evidence).toMatchObject({
		model: 'stand-in',
		decidedBy: 'model',
		guardrail: 'passed',
		decision: 'propose',
		quoteId: cheapest.id,
		vendorId: clearView.id,
		reason: 'Clear view is the cheapest eligible quote at £200.00',
		confidence: 0.8,
		stepCount: 3,
		restarts: 0,
		elapsedMs: 0,
	});
	expect(decision?.evidence.steps).toEqual([
		expect.objectContaining({ step: 1, tool: 'list_quotes', input: '{}', ok: true }),
		expect.objectContaining({
			step: 2,
			tool: 'vendor_history',
			input: `{"vendorId":${clearView.id}}`,
			ok: true,
		}),
		expect.objectContaining({
			step: 2,
			tool: 'vendor_history',
			input: `{"vendorId":${pane.id}}`,
		}),
	]);
});

test('with no eligible quote the stand-in asks for more: the job keeps quoting and a follow-up is due later', async () => {
	const clock = testClock();
	const jobId = await quotingJob(clock);
	const vendor = await unlicensedVendor('Cheap');
	await quoteFrom(jobId, vendor.id, 10_000, clock);

	const outcome = await runDispatchAgent(jobId, standIn(clock));

	expect(outcome).toMatchObject({ kind: 'recorded', final: { decision: 'need_more_quotes' } });
	expect((await getJob(jobId)).state).toBe('quoting');
	expect(await pendingFollowUps()).toMatchObject([
		{ type: agentFollowUp, payload: { jobId }, runAt: daysFrom(clock, 2) },
	]);
});

test('an escalation is recorded for a person and leaves the job quoting', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);

	const outcome = await runDispatchAgent(jobId, standIn(clock, { kind: 'escalates' }));

	expect(outcome).toMatchObject({
		kind: 'recorded',
		final: { decision: 'escalate', quoteId: null },
	});
	expect((await getJob(jobId)).state).toBe('quoting');
	const kinds = (await listEvents(jobId)).map((event) => event.kind);
	expect(kinds).toEqual(['transition', 'agent_decision']);
	expect(await pendingFollowUps()).toEqual([]);
});

test('a job that is no longer quoting gets no run and no event', async () => {
	const clock = testClock();
	const { jobId } = await jobWithThreeQuotes(clock);
	await moveJob(jobId, 'cancelled', 'user:ada', clock);

	const outcome = await runDispatchAgent(jobId, standIn(clock));

	expect(outcome).toEqual({ kind: 'not quoting', state: 'cancelled' });
	const kinds = (await listEvents(jobId)).map((event) => event.kind);
	expect(kinds).not.toContain('agent_decision');
});
