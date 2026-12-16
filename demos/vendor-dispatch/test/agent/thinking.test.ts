import * as v from 'valibot';
import { expect, test } from 'vitest';
import { AgentRunEvidence } from '../../lib/agent/runs.ts';
import { agentTaskHandlers } from '../../server/agent/task-handlers.ts';
import { requestAgentRun } from '../../server/agent/tasks.ts';
import type { Model } from '../../server/agent/model.ts';
import { maxRestarts } from '../../server/agent/settle.ts';
import { standInModel } from '../../server/agent/stand-in.ts';
import { type TestClock, testClock } from '../../server/clock.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { getJob } from '../../server/jobs/jobs.ts';
import { listTasks, runNext } from '../../server/tasks/queue.ts';
import { glazier, quoteFrom, quotingJob } from '../fixtures/agent-job.ts';

function modelThatThinks(thoughts: number, whileThinking: () => Promise<void>): Model {
	const standIn = standInModel();
	let thought = 0;
	return {
		name: standIn.name,
		async next(conversation) {
			const justListedQuotes = conversation.turns.length === 1;
			if (justListedQuotes && thought < thoughts) {
				thought += 1;
				await whileThinking();
			}
			return await standIn.next(conversation);
		},
	};
}

async function decision(jobId: number) {
	const events = await listEvents(jobId);
	const decided = events.find((event) => event.kind === 'agent_decision');
	if (!decided) throw new Error(`Job ${jobId} has no agent decision`);
	return v.parse(AgentRunEvidence, decided.evidence);
}

async function jobWithOneQuote(clock: TestClock) {
	const jobId = await quotingJob(clock);
	const first = await quoteFrom(jobId, (await glazier('First')).id, 20_000, clock);
	return { jobId, first };
}

test('a quote added while the model thinks is not blocked, and the run starts over', async () => {
	const clock = testClock();
	const { jobId } = await jobWithOneQuote(clock);
	const cheaperVendor = await glazier('Cheaper');
	let added: Awaited<ReturnType<typeof quoteFrom>> | undefined;
	const model = modelThatThinks(1, async () => {
		added = await quoteFrom(jobId, cheaperVendor.id, 15_000, clock);
	});
	const task = await requestAgentRun(jobId, clock);

	expect(await runNext(agentTaskHandlers(model), clock)).toMatchObject({
		id: task.id,
		status: 'done',
	});

	expect(added).toBeDefined();
	expect(await getJob(jobId)).toMatchObject({ proposedQuoteId: added?.id });
	expect(await decision(jobId)).toMatchObject({ quoteId: added?.id, restarts: 1 });
	expect(await listTasks('pending')).toEqual([]);
});

test('a quote added during the last allowed run is part of the final check', async () => {
	const clock = testClock();
	const { jobId, first } = await jobWithOneQuote(clock);
	const addedIds: number[] = [];
	const model = modelThatThinks(maxRestarts + 1, async () => {
		const vendor = await glazier(`Dearer ${addedIds.length + 1}`);
		const added = await quoteFrom(jobId, vendor.id, 30_000 + addedIds.length, clock);
		addedIds.push(added.id);
	});
	await requestAgentRun(jobId, clock);

	await runNext(agentTaskHandlers(model), clock);

	const evidence = await decision(jobId);
	expect(evidence).toMatchObject({
		decidedBy: 'model',
		quoteId: first.id,
		restarts: maxRestarts,
	});
	const checkedQuoteIds = evidence.candidates.map((candidate) => candidate.quoteId);
	expect(checkedQuoteIds).toEqual([first.id, ...addedIds]);
});
