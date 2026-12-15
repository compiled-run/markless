import { expect, test } from 'vitest';
import { balance } from '../server/balance.ts';
import { testClock } from '../server/clock.ts';
import { recordInvoice, recordPayment, recordRefund } from '../server/ledger.ts';
import { createJob } from './fixtures/create-job.ts';

const clock = testClock();

test('a refund larger than what has been paid is refused', async () => {
	const jobId = await createJob();
	await recordInvoice(clock, jobId, { amountCents: 5_000 });
	await recordPayment(clock, jobId, { amountCents: 3_000 });
	await recordRefund(clock, jobId, { amountCents: 1_000 });

	const tooLarge = await recordRefund(clock, jobId, { amountCents: 2_001 });
	expect(tooLarge).toBe('refund exceeds payments');

	const exact = await recordRefund(clock, jobId, { amountCents: 2_000 });
	expect(exact).toMatchObject({ kind: 'refund' });
	expect(await balance(jobId)).toBe(5_000);
});

test('two refunds at once that together exceed the payments: exactly one is recorded', async () => {
	for (let iteration = 0; iteration < 50; iteration++) {
		const jobId = await createJob();
		await recordPayment(clock, jobId, { amountCents: 1_000 });

		const results = await Promise.all([
			recordRefund(clock, jobId, { amountCents: 600 }),
			recordRefund(clock, jobId, { amountCents: 600 }),
		]);

		const refused = results.filter((result) => result === 'refund exceeds payments');
		expect(refused).toHaveLength(1);
		expect(await balance(jobId)).toBe(-400);
	}
});
