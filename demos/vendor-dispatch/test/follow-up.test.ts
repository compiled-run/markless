import { beforeEach, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { invoiceFollowUpDays, recordInvoice, recordPayment } from '../server/ledger.ts';
import { handlers, taskHandlers, type WriteJobEvent } from '../server/queue-handlers.ts';
import { listTasks, runNext } from '../server/queue.ts';
import { createSite } from '../server/sites.ts';

await sql`create table written_events (job_id bigint not null, actor text not null, evidence jsonb not null, created_at timestamptz not null)`;

beforeEach(async () => {
	await sql`delete from written_events`;
});

const writeEventToTestTable: WriteJobEvent = async (transaction, clock, event) => {
	await transaction`
		insert into written_events (job_id, actor, evidence, created_at)
		values (${event.jobId}, ${event.actor}, ${transaction.json(event.evidence)}, ${clock.now()})
	`;
};

const withTestEvents = taskHandlers(writeEventToTestTable);

async function createJob(clock: ReturnType<typeof testClock>): Promise<number> {
	const site = await createSite({ name: 'Riverside works', lat: 52.2, lng: 0.12 });
	const [job] = await sql<{ id: number }[]>`
		insert into jobs (site_id, trade, title, created_at, updated_at)
		values (${site.id}, 'plumbing', 'Leaking pipe', ${clock.now()}, ${clock.now()})
		returning id
	`;
	return job.id;
}

async function invoice(clock: ReturnType<typeof testClock>, jobId: number, amountCents: number) {
	const created = await recordInvoice(clock, jobId, { amountCents });
	if (created === 'no such job') throw new Error('the job should exist');
	return created;
}

test('an invoice schedules its follow-up for the set number of days later', async () => {
	const clock = testClock(new Date('2026-06-01T09:00:00Z'));
	const jobId = await createJob(clock);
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
	const missing = (await createJob(clock)) + 1_000;
	expect(await recordInvoice(clock, missing, { amountCents: 100 })).toBe('no such job');
	expect(await listTasks('pending')).toEqual([]);
});

test('when the follow-up comes due and the invoice is unpaid, it writes an event with the balance', async () => {
	const clock = testClock();
	const jobId = await createJob(clock);
	const created = await invoice(clock, jobId, 12_000);
	await recordPayment(clock, jobId, { amountCents: 2_000 });

	clock.advance(invoiceFollowUpDays - 1);
	expect(await runNext(clock, withTestEvents)).toBeUndefined();

	clock.advance(1);
	expect(await runNext(clock, withTestEvents)).toMatchObject({ status: 'done' });
	expect(await sql`select job_id, actor, evidence, created_at from written_events`).toEqual([
		{
			jobId,
			actor: 'task:follow-up-unpaid-invoice',
			evidence: { invoiceId: created.id, balanceCents: 10_000 },
			createdAt: clock.now(),
		},
	]);
});

test('when the invoice has been paid in full, the follow-up runs and writes nothing', async () => {
	const clock = testClock();
	const jobId = await createJob(clock);
	await invoice(clock, jobId, 12_000);
	await recordPayment(clock, jobId, { amountCents: 12_000 });

	clock.advance(invoiceFollowUpDays);
	expect(await runNext(clock, withTestEvents)).toMatchObject({ status: 'done' });
	expect(await sql`select job_id from written_events`).toEqual([]);
});

test('until job events are connected, an unpaid follow-up fails with a message that says so', async () => {
	const clock = testClock();
	const jobId = await createJob(clock);
	await invoice(clock, jobId, 12_000);

	clock.advance(invoiceFollowUpDays);
	expect(await runNext(clock, handlers)).toMatchObject({
		status: 'pending',
		attempts: 1,
		lastError: 'Job events are not connected yet: pass the job_events writer to taskHandlers',
	});
});
