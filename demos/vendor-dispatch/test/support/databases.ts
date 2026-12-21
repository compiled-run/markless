import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { inject } from 'vitest';

export type Admin = postgres.Sql;

export function connectAdmin(serverUrl: string): Admin {
	return postgres(`${serverUrl}/postgres`, { max: 1, onnotice: false });
}

export async function ensureLedger(admin: Admin) {
	await admin`
		create table if not exists test_databases (
			name text primary key,
			owner_pid int not null
		)
	`;
}

export async function dropLeftovers(admin: Admin): Promise<string[]> {
	const rows = await admin<
		{ name: string; owner_pid: number }[]
	>`select name, owner_pid from test_databases`;
	const dropped: string[] = [];
	for (const row of rows) {
		if (isAlive(row.owner_pid)) continue;
		await dropDatabase(admin, row.name);
		dropped.push(row.name);
	}
	return dropped;
}

export async function createDatabase(
	admin: Admin,
	template: string,
	ownerPid: number,
): Promise<string> {
	const name = `test_${ownerPid}_${randomBytes(4).toString('hex')}`;
	await admin`insert into test_databases (name, owner_pid) values (${name}, ${ownerPid})`;
	await admin`create database ${admin(name)} template ${admin(template)}`;
	return name;
}

export async function dropDatabase(admin: Admin, name: string) {
	await admin`drop database if exists ${admin(name)} with (force)`;
	await admin`delete from test_databases where name = ${name}`;
}

export async function emptyTestDatabase(): Promise<{ url: string; drop(): Promise<void> }> {
	const { serverUrl, ownerPid } = inject('postgres');
	const admin = connectAdmin(serverUrl);
	const name = await createDatabase(admin, 'template0', ownerPid);
	return {
		url: `${serverUrl}/${name}`,
		async drop() {
			await dropDatabase(admin, name);
			await admin.end();
		},
	};
}

export function isAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error instanceof Error && 'code' in error && error.code === 'EPERM';
	}
}
