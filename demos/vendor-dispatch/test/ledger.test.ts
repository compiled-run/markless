import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { balance, listEntries, recordInvoice, recordPayment, recordRefund } from '../server/ledger.ts';
import { createSite } from '../server/sites.ts';

const clock = testClock();

async function createJob(): Promise<number> {
	const site = await createSite({ name: 'Riverside works', lat: 52.2, lng: 0.12 });
	const [job] = await sql<{ id: number }[]>`
		insert into jobs (site_id, trade, title, created_at, updated_at)
		values (${site.id}, 'plumbing', 'Leaking pipe', ${clock.now()}, ${clock.now()})
		returning id
	`;
	return job.id;
}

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
	const entryClock = testClock(new Date('2026-05-01T10:00:00Z'));
	await recordInvoice(entryClock, jobId, { amountCents: 500, memo: 'Visit' });
	await recordPayment(entryClock, jobId, { amountCents: 200 });
	expect(await listEntries(jobId)).toMatchObject([
		{ jobId, kind: 'invoice', amountCents: 500, memo: 'Visit', createdAt: new Date('2026-05-01T10:00:00Z') },
		{ jobId, kind: 'payment', amountCents: 200, memo: null },
	]);
});

test('a job that does not exist has no balance, no entries and takes no entries', async () => {
	const missing = (await createJob()) + 1_000;
	expect(await balance(missing)).toBe('no such job');
	expect(await listEntries(missing)).toBe('no such job');
	expect(await recordInvoice(clock, missing, { amountCents: 100 })).toBe('no such job');
	expect(await recordPayment(clock, missing, { amountCents: 100 })).toBe('no such job');
	expect(await recordRefund(clock, missing, { amountCents: 100 })).toBe('no such job');
	expect(await sql`select id from ledger_entries`).toEqual([]);
});

test('a refund larger than what has been paid is refused', async () => {
	const jobId = await createJob();
	await recordInvoice(clock, jobId, { amountCents: 5_000 });
	await recordPayment(clock, jobId, { amountCents: 3_000 });
	await recordRefund(clock, jobId, { amountCents: 1_000 });
	expect(await recordRefund(clock, jobId, { amountCents: 2_001 })).toBe('refund exceeds payments');
	expect(await recordRefund(clock, jobId, { amountCents: 2_000 })).toMatchObject({ kind: 'refund' });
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
		expect(results.filter((result) => result === 'refund exceeds payments')).toHaveLength(1);
		expect(await balance(jobId)).toBe(-400);
	}
});

test.each([1.5, 0, -5, Number.NaN, 2 ** 53])('an amount of %s cents is refused before it reaches the database', async (amountCents) => {
	const jobId = await createJob();
	await expect(recordInvoice(clock, jobId, { amountCents })).rejects.toThrow(RangeError);
	await expect(recordPayment(clock, jobId, { amountCents })).rejects.toThrow(RangeError);
	await expect(recordRefund(clock, jobId, { amountCents })).rejects.toThrow(RangeError);
	expect(await sql`select id from ledger_entries`).toEqual([]);
});

test('the database itself refuses a zero or negative amount, a fraction and an unknown kind', async () => {
	const jobId = await createJob();
	function insert(kind: string, amountCents: number) {
		return sql`
			insert into ledger_entries (job_id, kind, amount_cents, created_at)
			values (${jobId}, ${kind}, ${amountCents}, ${clock.now()})
		`;
	}
	await expect(insert('payment', 0)).rejects.toMatchObject({ code: '23514', constraint_name: 'ledger_entries_amount_cents_check' });
	await expect(insert('payment', -5)).rejects.toMatchObject({ code: '23514', constraint_name: 'ledger_entries_amount_cents_check' });
	await expect(insert('payment', 1.5)).rejects.toMatchObject({ code: '22P02' });
	await expect(insert('gift', 100)).rejects.toMatchObject({ code: '23514', constraint_name: 'ledger_entries_kind_check' });
	await expect(insert('payment', 100)).resolves.toBeDefined();
});

test('the database refuses an entry for a job that does not exist', async () => {
	const missing = (await createJob()) + 1_000;
	await expect(
		sql`insert into ledger_entries (job_id, kind, amount_cents, created_at) values (${missing}, 'payment', 100, ${clock.now()})`,
	).rejects.toMatchObject({ code: '23503', constraint_name: 'ledger_entries_job_id_fkey' });
});

test('an entry can never be changed or deleted', async () => {
	const jobId = await createJob();
	const entry = await recordInvoice(clock, jobId, { amountCents: 1_000 });
	if (entry === 'no such job') throw new Error('the job should exist');
	await expect(sql`update ledger_entries set amount_cents = 1 where id = ${entry.id}`).rejects.toThrow(
		'ledger entries are never changed or deleted',
	);
	await expect(sql`delete from ledger_entries where id = ${entry.id}`).rejects.toThrow('ledger entries are never changed or deleted');
	expect(await balance(jobId)).toBe(1_000);
});

test('fifty payments recorded at once all count towards the balance', async () => {
	const jobId = await createJob();
	await recordInvoice(clock, jobId, { amountCents: 100_000 });
	const amounts = Array.from({ length: 50 }, (_, index) => 100 + index);
	await Promise.all(amounts.map((amountCents) => recordPayment(clock, jobId, { amountCents })));
	const paid = amounts.reduce((total, amount) => total + amount, 0);
	expect(await balance(jobId)).toBe(100_000 - paid);
	expect(await sql`select id from ledger_entries where kind = 'payment'`).toHaveLength(50);
});

test('no table stores a balance: it is always computed from the entries', async () => {
	expect(await sql`select table_name, column_name from information_schema.columns where table_schema = 'public' and column_name like '%balance%'`).toEqual([]);
});
