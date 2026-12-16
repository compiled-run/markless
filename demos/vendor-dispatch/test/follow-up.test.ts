import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { NotFoundError } from '../server/errors.ts';
import { listEvents } from '../server/jobs/events.ts';
import { invoiceFollowUpDays, recordInvoice, recordPayment } from '../server/ledger/ledger.ts';
import { handlers } from '../server/tasks/handlers.ts';
import { listTasks, runNext } from '../server/tasks/queue.ts';
import { createJob } from './fixtures/create-job.ts';

test('an invoice schedules its follow-up for the set number of days later', async () => {
	const clock = testClock(new Date('2026-06-01T09:00:00Z'));
	const jobId = await createJob();
	const created = await recordInvoice(jobId, { amountCents: 12_000 }, clock);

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

	const invoice = recordInvoice(missingJobId, { amountCents: 100 }, clock);
	await expect(invoice).rejects.toThrow(NotFoundError);
	expect(await listTasks('pending')).toEqual([]);
});

test('when the follow-up comes due and the invoice is unpaid, it notes the job', async () => {
	const clock = testClock();
	const jobId = await createJob();
	const created = await recordInvoice(jobId, { amountCents: 12_000 }, clock);
	await recordPayment(jobId, { amountCents: 2_000 }, clock);

	clock.advance(invoiceFollowUpDays - 1);
	expect(await runNext(handlers, clock)).toBeUndefined();

	clock.advance(1);
	expect(await runNext(handlers, clock)).toMatchObject({ status: 'done' });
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
	await recordInvoice(jobId, { amountCents: 12_000 }, clock);
	await recordPayment(jobId, { amountCents: 12_000 }, clock);

	clock.advance(invoiceFollowUpDays);
	expect(await runNext(handlers, clock)).toMatchObject({ status: 'done' });
	expect(await listEvents(jobId)).toEqual([]);
});
