import { expect, test } from 'vitest';
import { balance } from '../server/balance.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { recordInvoice, recordPayment, recordRefund } from '../server/ledger.ts';
import { createJob } from './fixtures/create-job.ts';

const clock = testClock();
const amountCheck = { code: '23514', constraint_name: 'ledger_entries_amount_cents_check' };
const kindCheck = { code: '23514', constraint_name: 'ledger_entries_kind_check' };
const jobReference = { code: '23503', constraint_name: 'ledger_entries_job_id_fkey' };
const notAnInteger = { code: '22P02' };
const appendOnly = 'ledger entries are never changed or deleted';

test.each([1.5, 0, -5, Number.NaN, 2 ** 53])(
	'an amount of %s cents is refused before it reaches the database',
	async (amountCents) => {
		const jobId = await createJob();

		await expect(recordInvoice(clock, jobId, { amountCents })).rejects.toThrow(RangeError);
		await expect(recordPayment(clock, jobId, { amountCents })).rejects.toThrow(RangeError);
		await expect(recordRefund(clock, jobId, { amountCents })).rejects.toThrow(RangeError);
		expect(await sql`select id from ledger_entries`).toEqual([]);
	},
);

test('the database itself refuses a bad amount and an unknown kind', async () => {
	const jobId = await createJob();

	await expect(insertEntry(jobId, 'payment', 0)).rejects.toMatchObject(amountCheck);
	await expect(insertEntry(jobId, 'payment', -5)).rejects.toMatchObject(amountCheck);
	await expect(insertEntry(jobId, 'payment', 1.5)).rejects.toMatchObject(notAnInteger);
	await expect(insertEntry(jobId, 'gift', 100)).rejects.toMatchObject(kindCheck);
	await expect(insertEntry(jobId, 'payment', 100)).resolves.toBeDefined();
});

test('the database refuses an entry for a job that does not exist', async () => {
	const missingJobId = (await createJob()) + 1_000;

	await expect(insertEntry(missingJobId, 'payment', 100)).rejects.toMatchObject(jobReference);
});

test('an entry can never be changed or deleted', async () => {
	const jobId = await createJob();
	const entry = await recordInvoice(clock, jobId, { amountCents: 1_000 });
	if (entry === 'no such job') throw new Error('the job should exist');

	const change = sql`update ledger_entries set amount_cents = 1 where id = ${entry.id}`;
	await expect(change).rejects.toThrow(appendOnly);

	const removal = sql`delete from ledger_entries where id = ${entry.id}`;
	await expect(removal).rejects.toThrow(appendOnly);

	expect(await balance(jobId)).toBe(1_000);
});

function insertEntry(jobId: number, kind: string, amountCents: number) {
	return sql`
		insert into ledger_entries (job_id, kind, amount_cents, created_at)
		values (${jobId}, ${kind}, ${amountCents}, ${clock.now()})
	`;
}
