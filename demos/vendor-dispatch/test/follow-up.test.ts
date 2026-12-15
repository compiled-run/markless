import { expect, test } from 'vitest';
import { type Clock, testClock } from '../server/clock.ts';
import { listEvents } from '../server/events.ts';
import { invoiceFollowUpDays, recordInvoice, recordPayment } from '../server/ledger.ts';
import { handlers } from '../server/queue-handlers.ts';
import { listTasks, runNext } from '../server/queue.ts';
import { createJob } from './fixtures/create-job.ts';

test('an invoice schedules its follow-up for the set number of days later', async () => {
	const clock = testClock(new Date('2026-06-01T09:00:00Z'));
	const jobId = await createJob();
	const created = await invoice(clock, jobId, 12_000);

	expect(await listTasks('pending')).toMatchObject([
		{
			type: 'follow-up-unpaid-invoice',
			runAt: new Date(Date.UTC(2026, 5, 1 + invoiceFollowUpDays, 9)),
			payload: { jobId, invoiceId: created.id },
		},
	]);
});

test('an invoice for a job that does not exist schedules nothing', async () => {
	const clock = testClock();
	const missingJobId = (await createJob()) + 1_000;

	expect(await recordInvoice(clock, missingJobId, { amountCents: 100 })).toBe('no such job');
	expect(await listTasks('pending')).toEqual([]);
});

test('when the follow-up comes due and the invoice is unpaid, it notes the job', async () => {
	const clock = testClock();
	const jobId = await createJob();
	const created = await invoice(clock, jobId, 12_000);
	await recordPayment(clock, jobId, { amountCents: 2_000 });

	clock.advance(invoiceFollowUpDays - 1);
	expect(await runNext(clock, handlers)).toBeUndefined();

	clock.advance(1);
	expect(await runNext(clock, handlers)).toMatchObject({ status: 'done' });
	expect(await listEvents(jobId)).toMatchObject([
		{
			kind: 'note',
			actor: 'task:follow-up-unpaid-invoice',
			evidence: { invoiceId: created.id, balanceCents: 10_000 },
			createdAt: clock.now(),
		},
	]);
});

test('when the invoice has been paid in full, the follow-up runs and notes nothing', async () => {
	const clock = testClock();
	const jobId = await createJob();
	await invoice(clock, jobId, 12_000);
	await recordPayment(clock, jobId, { amountCents: 12_000 });

	clock.advance(invoiceFollowUpDays);
	expect(await runNext(clock, handlers)).toMatchObject({ status: 'done' });
	expect(await listEvents(jobId)).toEqual([]);
});

async function invoice(clock: Clock, jobId: number, amountCents: number) {
	const created = await recordInvoice(clock, jobId, { amountCents });
	if (created === 'no such job') throw new Error('the job should exist');
	return created;
}
