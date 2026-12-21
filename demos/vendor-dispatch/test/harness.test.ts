import { spawnSync } from 'node:child_process';
import { afterAll, expect, inject, test } from 'vitest';
import { sql } from '../server/db.ts';
import { connectAdmin, createDatabase, dropDatabase, dropLeftovers } from './support/databases.ts';

const { serverUrl, template, ownerPid } = inject('postgres');
const admin = connectAdmin(serverUrl);

afterAll(() => admin.end());

test('this file has its own database, cloned from the template and recorded in the ledger', async () => {
	const [{ database }] = await sql`select current_database() as database`;
	expect(database).not.toBe(template);
	expect(await admin`select owner_pid from test_databases where name = ${database}`).toEqual([
		{ owner_pid: ownerPid },
	]);
});

test('nobody stays connected to the template, so files can clone it at any time', async () => {
	expect(await admin`select pid from pg_stat_activity where datname = ${template}`).toEqual([]);
});

test('a database whose owning process has died is dropped by its exact name', async () => {
	const deadPid = spawnSync(process.execPath, ['-e', '']).pid;
	const leftover = await createDatabase(admin, 'template0', deadPid);
	const stillOwned = await createDatabase(admin, 'template0', ownerPid);

	expect(await dropLeftovers(admin)).toEqual([leftover]);

	const remaining =
		await admin`select datname from pg_database where datname in (${leftover}, ${stillOwned})`;
	expect(remaining).toEqual([{ datname: stillOwned }]);
	expect(await admin`select name from test_databases where name = ${leftover}`).toEqual([]);
	await dropDatabase(admin, stillOwned);
});
