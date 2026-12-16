import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { sql } from '../server/db.ts';

const dbModule = fileURLToPath(new URL('../server/db.ts', import.meta.url));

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

test('a connection waits at most 5 s for a lock and 15 s for a statement', async () => {
	const [lock] = await sql`show lock_timeout`;
	const [statement] = await sql`show statement_timeout`;
	expect([lock.lockTimeout, statement.statementTimeout]).toEqual(['5s', '15s']);
});

test('a process that used the pool can exit once its connections go idle', async () => {
	const imported = `const { sql } = await import(${JSON.stringify(dbModule)});`;
	const script = `${imported} await sql\`select 1\`;`;
	const child = spawn(process.execPath, ['--input-type=module', '--eval', script], {
		env: { ...process.env },
		stdio: 'inherit',
	});
	const [code] = await once(child, 'exit');
	expect(code).toBe(0);
}, 15_000);
