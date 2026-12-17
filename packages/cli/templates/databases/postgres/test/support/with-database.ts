import { spawn } from 'node:child_process';
import postgres from 'postgres';
import { testClock } from '#server/clock.ts';
import { migrate } from '#server/migrate.ts';
import { startServer } from './cluster.ts';

export async function withMigratedDatabase<Result>(
	use: (url: string) => Promise<Result>,
): Promise<Result> {
	const server = await startServer();
	const admin = postgres(`${server.serverUrl}/postgres`, { max: 1, onnotice: false });
	const name = `schema_${process.pid}`;
	try {
		await admin`create database ${admin(name)}`;
		const url = `${server.serverUrl}/${name}`;
		const pool = postgres(url, { max: 1, onnotice: false });
		await migrate(pool, testClock());
		await pool.end();
		return await use(url);
	} finally {
		await admin`drop database if exists ${admin(name)} with (force)`;
		await admin.end();
		await server.stop();
	}
}

function run(command: string, args: string[], url: string): Promise<number> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			env: { ...process.env, DATABASE_URL: url },
			stdio: 'inherit',
		});
		const forward = (signal: NodeJS.Signals) => child.kill(signal);
		process.on('SIGINT', forward).on('SIGTERM', forward);
		child.on('error', reject);
		child.on('exit', (code, signal) => {
			process.off('SIGINT', forward).off('SIGTERM', forward);
			resolve(code ?? (signal ? 1 : 0));
		});
	});
}

if (import.meta.main) {
	const [command, ...args] = process.argv.slice(2);
	if (!command) throw new Error('Usage: node test/support/with-database.ts <command> [...args]');
	const given = process.env.DATABASE_URL;
	process.exitCode = given
		? await run(command, args, given)
		: await withMigratedDatabase((url) => run(command, args, url));
}
