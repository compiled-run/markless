import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Sql } from 'postgres';
import type { Clock } from './clock.ts';

export const migrationsDirectory = join(import.meta.dirname, '..', 'migrations');

const migrationLockKey = 72_406_001;

export async function migrate(
	sql: Sql,
	clock: Clock,
	directory = migrationsDirectory,
): Promise<string[]> {
	const applied: string[] = [];
	for (const file of await migrationFiles(directory)) {
		const version = file.replace(/\.sql$/, '');
		await sql.begin(async (transaction) => {
			await transaction`select pg_advisory_xact_lock(${migrationLockKey})`;
			await transaction`set local client_min_messages = warning`;
			await transaction`
				create table if not exists schema_migrations (
					version text primary key,
					applied_at timestamptz not null
				)
			`;
			const done = await transaction`
				select 1
				from schema_migrations
				where version = ${version}
			`;
			if (done.length > 0) return;
			await transaction.file(join(directory, file));
			await transaction`
				insert into schema_migrations (version, applied_at)
				values (${version}, ${clock.now()})
			`;
			applied.push(version);
		});
	}
	return applied;
}

async function migrationFiles(directory: string): Promise<string[]> {
	const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
	const numbers = new Set<string>();
	for (const file of files) {
		const number = /^(\d{3})_[a-z0-9_]+\.sql$/.exec(file)?.[1];
		if (!number) throw new Error(`Migration ${file} must be named like 001_create_things.sql`);
		if (numbers.has(number)) throw new Error(`Two migrations share the number ${number}`);
		numbers.add(number);
	}
	return files;
}

if (import.meta.main) {
	const { sql } = await import('./db.ts');
	const { systemClock } = await import('./clock.ts');

	const applied = await migrate(sql, systemClock);
	console.log(applied.length === 0 ? 'Nothing to apply.' : `Applied ${applied.join(', ')}.`);
	await sql.end();
}
