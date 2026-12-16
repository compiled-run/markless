import { expect, test } from 'vitest';
import { balance } from '../../server/ledger/balance.ts';
import { testClock } from '../../server/clock.ts';
import { ConflictError } from '../../server/errors.ts';
import { recordInvoice, recordPayment, recordRefund } from '../../server/ledger/ledger.ts';
import { createJob } from '../fixtures/create-job.ts';

const clock = testClock();

test('a refund larger than what has been paid is refused', async () => {
	const jobId = await createJob();
	await recordInvoice(jobId, { amountCents: 5_000 }, clock);
	await recordPayment(jobId, { amountCents: 3_000 }, clock);
	await recordRefund(jobId, { amountCents: 1_000 }, clock);

	const tooLarge = recordRefund(jobId, { amountCents: 2_001 }, clock);
	await expect(tooLarge).rejects.toThrow(ConflictError);

	const exact = await recordRefund(jobId, { amountCents: 2_000 }, clock);
	expect(exact).toMatchObject({ kind: 'refund' });
	expect(await balance(jobId)).toBe(5_000);
});

test('two refunds at once that together exceed the payments: exactly one is recorded', async () => {
	for (let iteration = 0; iteration < 50; iteration++) {
		const jobId = await createJob();
		await recordPayment(jobId, { amountCents: 1_000 }, clock);

		const results = await Promise.allSettled([
			recordRefund(jobId, { amountCents: 600 }, clock),
			recordRefund(jobId, { amountCents: 600 }, clock),
		]);

		const refused = results.filter((result) => result.status === 'rejected');
		expect(refused).toHaveLength(1);
		expect(refused[0]).toMatchObject({ reason: expect.any(ConflictError) });
		expect(await balance(jobId)).toBe(-400);
	}
});
