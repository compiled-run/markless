import type { TransactionSql } from 'postgres';
import { beforeAll, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { handleOnce } from '../server/sms/webhooks.ts';

const clock = testClock();

beforeAll(async () => {
	await sql`create table if not exists test_effects (delivery_key text not null)`;
});

async function recordEffect(transaction: TransactionSql, key: string) {
	await transaction`insert into test_effects (delivery_key) values (${key})`;
}

async function effectCount(key: string) {
	const [{ count }] = await sql<
		{ count: number }[]
	>`select count(*) from test_effects where delivery_key = ${key}`;
	return count;
}

async function receiptCount(provider: string, key: string) {
	const [{ count }] = await sql<{ count: number }[]>`
		select count(*) from webhook_receipts where provider = ${provider} and idempotency_key = ${key}
	`;
	return count;
}

async function untilAnotherSessionWaitsOn(transaction: TransactionSql) {
	const [{ ownPid }] = await transaction<
		{ ownPid: number }[]
	>`select pg_backend_pid() as own_pid`;
	// Poll from the pool: inside a transaction pg_stat_activity is frozen once read.
	for (;;) {
		const [{ waiting }] = await sql<{ waiting: number }[]>`
			select count(*) as waiting from pg_stat_activity where ${ownPid}::int = any(pg_blocking_pids(pid))
		`;
		if (waiting > 0) return;
	}
}

test('the first delivery runs the effect and records a receipt', async () => {
	const ran = await handleOnce('test', 'first-1', clock, (transaction) =>
		recordEffect(transaction, 'first-1'),
	);
	expect(ran).toBe(true);
	expect(await effectCount('first-1')).toBe(1);
	expect(await receiptCount('test', 'first-1')).toBe(1);
});

test('a second delivery of the same key succeeds without running the effect again', async () => {
	const effect = (transaction: TransactionSql) => recordEffect(transaction, 'again-1');
	await handleOnce('test', 'again-1', clock, effect);
	expect(await handleOnce('test', 'again-1', clock, effect)).toBe(false);
	expect(await effectCount('again-1')).toBe(1);
});

test('the same key from two providers is two different deliveries', async () => {
	expect(await handleOnce('first-provider', 'shared-1', clock, async () => {})).toBe(true);
	expect(await handleOnce('second-provider', 'shared-1', clock, async () => {})).toBe(true);
});

test('two deliveries at the same instant run the effect once, and the second waits for the first to commit', async () => {
	for (let round = 0; round < 50; round++) {
		const key = `race-${round}`;
		const deliver = () =>
			handleOnce('test', key, clock, async (transaction) => {
				await untilAnotherSessionWaitsOn(transaction);
				await recordEffect(transaction, key);
			});
		const results = await Promise.all([deliver(), deliver()]);
		expect(results.sort()).toEqual([false, true]);
		expect(await effectCount(key)).toBe(1);
	}
});

test('an effect that throws rolls back the receipt, so a retry runs the effect', async () => {
	const failing = handleOnce('test', 'retry-1', clock, async (transaction) => {
		await recordEffect(transaction, 'retry-1');
		throw new Error('assignment service timed out');
	});
	await expect(failing).rejects.toThrow('assignment service timed out');
	expect(await receiptCount('test', 'retry-1')).toBe(0);
	expect(await effectCount('retry-1')).toBe(0);

	expect(
		await handleOnce('test', 'retry-1', clock, (transaction) =>
			recordEffect(transaction, 'retry-1'),
		),
	).toBe(true);
	expect(await effectCount('retry-1')).toBe(1);
});
