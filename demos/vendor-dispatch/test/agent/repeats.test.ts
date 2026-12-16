import { expect, test } from 'vitest';
import { runAgent } from '../../server/agent/agent.ts';
import { testClock } from '../../server/clock.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { moveJob } from '../../server/jobs/jobs.ts';
import { addQuote } from '../../server/quotes/quotes.ts';
import { createVendor } from '../../server/vendors.ts';
import { createJob } from '../fixtures/create-job.ts';

const clock = testClock();

async function quotingJobNobodyQualifiesFor() {
	const jobId = await createJob();
	await moveJob(jobId, 'quoting', 'user:ada', clock);
	const roofer = await createVendor({
		name: 'Roofs only',
		lat: 52.2,
		lng: 0.12,
		serviceRadiusKm: 10,
		active: true,
		trades: [{ trade: 'roofing', licensedUntil: new Date('2099-01-01T00:00:00Z') }],
	});
	await addQuote(jobId, { vendorId: roofer.id, amountCents: 9_000 }, clock);
	return jobId;
}

async function decisionCount(jobId: number) {
	const events = await listEvents(jobId);
	return events.filter((event) => event.kind === 'agent_decision').length;
}

test('a run that repeats the latest decision records nothing and says so', async () => {
	const jobId = await quotingJobNobodyQualifiesFor();

	expect((await runAgent(jobId, clock)).recorded).toBe(true);
	expect(await runAgent(jobId, clock)).toMatchObject({ quoteId: null, recorded: false });
	expect(await decisionCount(jobId)).toBe(1);
});

test('fifty runs at once record one decision', async () => {
	const jobId = await quotingJobNobodyQualifiesFor();

	const runs = await Promise.all(Array.from({ length: 50 }, () => runAgent(jobId, clock)));

	expect(runs.filter((run) => run.recorded)).toHaveLength(1);
	expect(await decisionCount(jobId)).toBe(1);
});

test('a run whose candidates changed is recorded again', async () => {
	const jobId = await quotingJobNobodyQualifiesFor();
	await runAgent(jobId, clock);
	const otherRoofer = await createVendor({
		name: 'More roofs',
		lat: 52.2,
		lng: 0.12,
		serviceRadiusKm: 10,
		active: true,
		trades: [],
	});
	await addQuote(jobId, { vendorId: otherRoofer.id, amountCents: 8_000 }, clock);

	expect((await runAgent(jobId, clock)).recorded).toBe(true);
	expect(await decisionCount(jobId)).toBe(2);
});
