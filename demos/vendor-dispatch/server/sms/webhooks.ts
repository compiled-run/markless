import type { TransactionSql } from 'postgres';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';

export type WebhookEffect = (transaction: TransactionSql) => Promise<void>;

export async function handleOnce(
	provider: string,
	key: string,
	clock: Clock,
	effect: WebhookEffect,
): Promise<boolean> {
	return await sql.begin(async (transaction) => {
		const inserted = await transaction<{ idempotencyKey: string }[]>`
			insert into webhook_receipts (provider, idempotency_key, received_at)
			values (${provider}, ${key}, ${clock.now()})
			on conflict do nothing
			returning idempotency_key
		`;
		if (inserted.length === 0) return false;

		await effect(transaction);
		return true;
	});
}
