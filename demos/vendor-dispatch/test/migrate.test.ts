import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { migrate, migrationsDirectory } from '../server/migrate.ts';
import { emptyTestDatabase } from './support/databases.ts';

let directory: string;
const cleanups: Array<() => Promise<void>> = [];

beforeAll(async () => {
	directory = await mkdtemp(join(tmpdir(), 'vendor-dispatch-migrations-'));
});

afterAll(async () => {
	for (const cleanup of cleanups.reverse()) await cleanup();
	await rm(directory, { recursive: true, force: true });
});

async function emptyDatabase() {
	const database = await emptyTestDatabase();
	const pool = postgres(database.url, { onnotice: false });
	cleanups.push(database.drop, () => pool.end());
	return { url: database.url, pool };
}

async function writeMigrations(folder: string, files: Record<string, string>) {
	const path = join(directory, folder);
	await mkdir(path);
	for (const [name, text] of Object.entries(files)) await writeFile(join(path, name), text);
	return path;
}

test('a fresh database takes every migration of the app, in number order', async () => {
	const { pool } = await emptyDatabase();
	const files = (await readdir(migrationsDirectory))
		.filter((file) => file.endsWith('.sql'))
		.sort();

	const applied = await migrate(pool, testClock());

	expect(applied).toEqual(files.map((file) => file.replace(/\.sql$/, '')));
	expect(await migrate(pool, testClock())).toEqual([]);
});

test('two runners started at once apply each file exactly once', async () => {
	const folder = await writeMigrations('race', {
		'001_counters.sql': 'create table counters (name text primary key, runs int not null);',
		'002_first_run.sql': "insert into counters values ('first', 1);",
		'003_second_run.sql': "insert into counters values ('second', 1);",
	});
	const { url, pool } = await emptyDatabase();
	const otherPool = postgres(url, { onnotice: false });
	cleanups.push(() => otherPool.end());

	const [applied, otherApplied] = await Promise.all([
		migrate(pool, testClock(), folder),
		migrate(otherPool, testClock(), folder),
	]);

	expect([...applied, ...otherApplied].sort()).toEqual([
		'001_counters',
		'002_first_run',
		'003_second_run',
	]);
	expect(await pool`select name from counters order by name`).toEqual([
		{ name: 'first' },
		{ name: 'second' },
	]);
	expect(await pool`select version from schema_migrations order by version`).toHaveLength(3);
});

test('a file that fails leaves nothing of itself applied, and later files do not run', async () => {
	const folder = await writeMigrations('failing', {
		'001_notes.sql': 'create table notes (body text not null);',
		'002_broken.sql': "insert into notes values ('half'); select * from no_such_table;",
		'003_after.sql': 'create table after_broken (id int);',
	});
	const { pool } = await emptyDatabase();

	await expect(migrate(pool, testClock(), folder)).rejects.toThrow(/no_such_table/);

	expect(await pool`select version from schema_migrations`).toEqual([{ version: '001_notes' }]);
	expect(await pool`select body from notes`).toEqual([]);
	expect(await pool`select to_regclass('after_broken') as found`).toEqual([{ found: null }]);
});

test('the applied time comes from the clock it is given', async () => {
	const folder = await writeMigrations('clock', { '001_one.sql': 'create table one (id int);' });
	const { pool } = await emptyDatabase();
	await migrate(pool, testClock(new Date('2026-02-03T04:05:06Z')), folder);
	const [row] = await pool`select applied_at from schema_migrations`;
	expect(row.applied_at).toEqual(new Date('2026-02-03T04:05:06Z'));
});

test('two files with the same number are refused before anything runs', async () => {
	const folder = await writeMigrations('duplicate', {
		'001_one.sql': 'create table one (id int);',
		'001_also_one.sql': 'create table also_one (id int);',
	});
	const { pool } = await emptyDatabase();
	await expect(migrate(pool, testClock(), folder)).rejects.toThrow(
		'Two migrations share the number 001',
	);
	expect(await pool`select to_regclass('one') as found`).toEqual([{ found: null }]);
});
