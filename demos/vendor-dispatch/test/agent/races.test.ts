import { afterAll, expect, test } from 'vitest';
import { runAgent } from '../../server/agent/agent.ts';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { ConflictError } from '../../server/errors.ts';
import { moveJob } from '../../server/jobs/jobs.ts';
import { addQuote } from '../../server/quotes/quotes.ts';
import { createVendor } from '../../server/vendors.ts';
import { openOtherConnections, waitForLockWaiters } from '../fixtures/connections.ts';
import { createJob } from '../fixtures/create-job.ts';

const clock = testClock();
const lockHolder = openOtherConnections(1);

afterAll(() => lockHolder.end());

async function plumber(name: string) {
	return await createVendor({
		name,
		lat: 52.2,
		lng: 0.12,
		serviceRadiusKm: 10,
		active: true,
		trades: [{ trade: 'plumbing', licensedUntil: new Date('2099-01-01T00:00:00Z') }],
	});
}

async function quotingJobWithDearQuote() {
	const jobId = await createJob();
	await moveJob(jobId, 'quoting', 'user:ada', clock);
	const dearVendor = await plumber('Dear');
	const cheapVendor = await plumber('Cheap');
	const dear = await addQuote(jobId, { vendorId: dearVendor.id, amountCents: 10_000 }, clock);
	return { jobId, dear, cheapVendorId: cheapVendor.id };
}

async function whileJobIsLocked(jobId: number, start: () => Promise<void>) {
	await lockHolder.begin(async (transaction) => {
		await transaction`select id from jobs where id = ${jobId} for update`;
		await start();
	});
}

test('a quote that is being added when the agent runs is part of the decision', async () => {
	for (let round = 0; round < 50; round += 1) {
		const { jobId, cheapVendorId } = await quotingJobWithDearQuote();
		const cheap = { vendorId: cheapVendorId, amountCents: 5_000 };

		let adding: ReturnType<typeof addQuote> | undefined;
		let deciding: ReturnType<typeof runAgent> | undefined;
		await whileJobIsLocked(jobId, async () => {
			adding = addQuote(jobId, cheap, clock);
			await waitForLockWaiters(sql, 1);
			deciding = runAgent(jobId, clock);
			await waitForLockWaiters(sql, 2);
		});

		const added = await adding;
		const decision = await deciding;
		expect(decision?.quoteId).toBe(added?.id);
		expect(decision?.evidence.candidates).toHaveLength(2);
	}
});

test('a quote arriving after the decision is refused: the job is no longer quoting', async () => {
	for (let round = 0; round < 50; round += 1) {
		const { jobId, dear, cheapVendorId } = await quotingJobWithDearQuote();
		const cheap = { vendorId: cheapVendorId, amountCents: 5_000 };

		let deciding: ReturnType<typeof runAgent> | undefined;
		let adding: ReturnType<typeof addQuote> | undefined;
		await whileJobIsLocked(jobId, async () => {
			deciding = runAgent(jobId, clock);
			await waitForLockWaiters(sql, 1);
			adding = addQuote(jobId, cheap, clock);
			adding.catch(() => {});
			await waitForLockWaiters(sql, 2);
		});

		expect((await deciding)?.quoteId).toBe(dear.id);
		await expect(adding).rejects.toThrow(
			new ConflictError(`Job ${jobId} is awaiting approval, so it is not taking quotes`),
		);
	}
});
