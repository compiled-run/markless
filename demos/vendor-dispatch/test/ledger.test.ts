import { expect, test } from 'vitest';
import { balance } from '../server/balance.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { listEntries, recordInvoice, recordPayment, recordRefund } from '../server/ledger.ts';
import { createJob } from './fixtures/create-job.ts';

const clock = testClock();

test('the balance follows the entries: invoices and refunds add, payments subtract', async () => {
	const jobId = await createJob();
	expect(await balance(jobId)).toBe(0);

	await recordInvoice(clock, jobId, { amountCents: 10_000, memo: 'Call-out and repair' });
	await recordPayment(clock, jobId, { amountCents: 4_000 });
	await recordRefund(clock, jobId, { amountCents: 1_000, memo: 'Part not needed' });
	await recordInvoice(clock, jobId, { amountCents: 2_500 });

	expect(await balance(jobId)).toBe(9_500);
});

test('entries are listed in order with their kind, amount, memo and clock time', async () => {
	const jobId = await createJob();
	const morning = new Date('2026-05-01T10:00:00Z');
	const entryClock = testClock(morning);
	await recordInvoice(entryClock, jobId, { amountCents: 500, memo: 'Visit' });
	await recordPayment(entryClock, jobId, { amountCents: 200 });

	expect(await listEntries(jobId)).toMatchObject([
		{ jobId, kind: 'invoice', amountCents: 500, memo: 'Visit', createdAt: morning },
		{ jobId, kind: 'payment', amountCents: 200, memo: null, createdAt: morning },
	]);
});

test('a job that does not exist has no balance, no entries and takes no entries', async () => {
	const missingJobId = (await createJob()) + 1_000;
	const entry = { amountCents: 100 };

	expect(await balance(missingJobId)).toBe('no such job');
	expect(await listEntries(missingJobId)).toBe('no such job');
	expect(await recordInvoice(clock, missingJobId, entry)).toBe('no such job');
	expect(await recordPayment(clock, missingJobId, entry)).toBe('no such job');
	expect(await recordRefund(clock, missingJobId, entry)).toBe('no such job');
	expect(await sql`select id from ledger_entries`).toEqual([]);
});

test('fifty payments recorded at once all count towards the balance', async () => {
	const jobId = await createJob();
	await recordInvoice(clock, jobId, { amountCents: 100_000 });
	const amounts = Array.from({ length: 50 }, (_, index) => 100 + index);

	await Promise.all(amounts.map((amountCents) => recordPayment(clock, jobId, { amountCents })));

	const paid = amounts.reduce((total, amount) => total + amount, 0);
	expect(await balance(jobId)).toBe(100_000 - paid);
});

test('no table stores a balance: it is always computed from the entries', async () => {
	const balanceColumns = await sql`
		select table_name, column_name
		from information_schema.columns
		where table_schema = 'public' and column_name like '%balance%'
	`;
	expect(balanceColumns).toEqual([]);
});
