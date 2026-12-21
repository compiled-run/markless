import { expect, test } from 'vitest';
import { sql } from '../server/db.ts';

test('column names come back in camelCase', async () => {
	expect(await sql`select 1 as site_id`).toEqual([{ siteId: 1 }]);
});

test('keys inside a JSON value come back exactly as stored', async () => {
	const stored = {
		work_order_id: 'WO-1',
		site: { post_code: 'AB1 2CD' },
		lines: [{ unit_price: 5 }],
	};
	const [row] = await sql`select ${sql.json(stored)}::jsonb as stored_value`;
	expect(row.storedValue).toEqual(stored);
});
