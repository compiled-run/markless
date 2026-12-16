import { expect, test } from 'vitest';
import type { JobEvent } from '../../lib/jobs/jobs.ts';
import { maxSteps } from '../../server/agent/converse.ts';
import { runDispatchAgent } from '../../server/agent/run.ts';
import type { Script } from '../../server/agent/stand-in.ts';
import { type TestClock, testClock } from '../../server/clock.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { getJob } from '../../server/jobs/jobs.ts';
import { jobWithThreeQuotes, standIn } from '../fixtures/agent-job.ts';

const day = 24 * 60 * 60 * 1000;

async function runWith(script: (clock: TestClock) => Script) {
	const clock = testClock();
	const quotes = await jobWithThreeQuotes(clock);
	await runDispatchAgent(quotes.jobId, standIn(clock, script(clock)));
	return { ...quotes, job: await getJob(quotes.jobId), evidence: await decision(quotes.jobId) };
}

async function decision(jobId: number): Promise<JobEvent['evidence']> {
	const event = (await listEvents(jobId)).find(
		(candidate) => candidate.kind === 'agent_decision',
	);
	if (!event) throw new Error(`Job ${jobId} has no agent decision`);
	return event.evidence;
}

function fallbackProposal(quoteId: number, because: string) {
	return {
		decidedBy: 'fallback rule',
		fallbackBecause: because,
		decision: 'propose',
		quoteId,
		reason: 'Clear view is the cheapest qualified glazing vendor in range',
		confidence: null,
	};
}

test('a proposal from an ineligible vendor is refused and the rule decides instead', async () => {
	const run = await runWith(() => ({ kind: 'proposes-ineligible-vendor' }));
	const refusal =
		`Quote ${run.ineligible.id} is from an ineligible vendor: ` + 'vendor does not do glazing';

	expect(run.evidence).toMatchObject({
		...fallbackProposal(run.cheapest.id, refusal),
		guardrail: 'refused',
		refusal,
		answerAsReturned: expect.stringContaining(`"quoteId":${run.ineligible.id}`),
	});
	expect(run.job).toMatchObject({ state: 'awaiting_approval', proposedQuoteId: run.cheapest.id });
});

test("a proposal of another job's quote is refused and the rule decides instead", async () => {
	const clock = testClock();
	const other = await jobWithThreeQuotes(clock);
	const run = await runWith(() => ({ kind: 'proposes-quote', quoteId: other.cheapest.id }));
	const refusal = `Quote ${other.cheapest.id} is not a pending quote on this job`;

	expect(run.evidence).toMatchObject({
		...fallbackProposal(run.cheapest.id, refusal),
		guardrail: 'refused',
	});
	expect((await getJob(other.jobId)).state).toBe('quoting');
});

test('a malformed answer is stored as returned and the rule decides', async () => {
	const run = await runWith(() => ({ kind: 'malformed-answer' }));

	expect(run.evidence).toMatchObject({
		...fallbackProposal(run.cheapest.id, 'The answer did not match the answer schema'),
		guardrail: 'not reached',
		answerAsReturned: '{"decision":"hire","vendor":"whoever is free","confidence":"high"}',
		stepCount: 1,
	});
});

test('a tool call with bad input gets an error result, and the model carries on', async () => {
	const run = await runWith(() => ({ kind: 'bad-tool-input' }));

	expect(run.evidence).toMatchObject({ decidedBy: 'model', quoteId: run.cheapest.id });
	expect(run.evidence.steps).toContainEqual({
		step: 1,
		tool: 'vendor_history',
		input: '{"vendorId":"the cheap one"}',
		ok: false,
		result: 'Invalid input: Enter an id',
	});
});

test('a model that never answers stops at the step limit and the rule decides', async () => {
	const run = await runWith(() => ({ kind: 'never-answers' }));
	const because = `The model did not answer within ${maxSteps} steps`;

	expect(run.evidence).toMatchObject({
		...fallbackProposal(run.cheapest.id, because),
		stepCount: maxSteps,
		answerAsReturned: null,
	});
	expect(run.evidence.steps).toHaveLength(maxSteps);
});

test('a model that throws is recorded with its message and the rule decides', async () => {
	const run = await runWith(() => ({ kind: 'throws' }));
	const because = 'The model failed: The model service is unavailable';

	expect(run.evidence).toMatchObject({
		...fallbackProposal(run.cheapest.id, because),
		stepCount: 1,
	});
});

test('a model slower than the time budget is cut off and the rule decides', async () => {
	const run = await runWith((clock) => ({ kind: 'too-slow', clock }));

	expect(run.evidence).toMatchObject({
		...fallbackProposal(run.cheapest.id, 'The model took longer than 60 seconds'),
		stepCount: 1,
		elapsedMs: day,
	});
});
