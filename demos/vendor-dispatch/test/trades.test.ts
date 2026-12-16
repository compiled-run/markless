import postgres from 'postgres';
import * as v from 'valibot';
import { expect, test } from 'vitest';
import { CreateJobRequest } from '../lib/jobs/jobs.ts';
import { trades } from '../lib/trades.ts';
import { testClock } from '../server/clock.ts';
import { migrate } from '../server/migrate.ts';
import { emptyTestDatabase } from './support/databases.ts';

test('the trade codes seeded by the migrations name exactly the trades the app knows', async () => {
	const database = await emptyTestDatabase();
	const pool = postgres(database.url, { onnotice: false });
	try {
		await migrate(pool, testClock());
		const rows = await pool<{ trade: string }[]>`select distinct trade from trade_codes`;
		expect(rows.map((row) => row.trade).sort()).toEqual([...trades].sort());
	} finally {
		await pool.end();
		await database.drop();
	}
});

test('a job for a trade outside the list is refused, naming the field', () => {
	const result = v.safeParse(CreateJobRequest, {
		siteId: 1,
		trade: 'juggling',
		title: 'Entertain',
	});
	expect(result.success).toBe(false);
	expect(result.issues?.map((issue) => v.getDotPath(issue))).toEqual(['trade']);
});
