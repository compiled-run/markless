// Runs a command with DATABASE_URL naming a migrated database, as Reylo's type check and build need.
import { spawn } from 'node:child_process';
import postgres from 'postgres';
import { testClock } from '../server/clock.ts';
import { migrate } from '../server/migrate.ts';
import { startServer } from '../test/support/cluster.ts';

const [command, ...args] = process.argv.slice(2);
if (!command) throw new Error('Usage: node scripts/with-database.ts <command> [...arguments]');

process.exitCode = process.env.DATABASE_URL
	? await run(process.env)
	: await withThrowawayDatabase((url) => run({ ...process.env, DATABASE_URL: url }));

async function withThrowawayDatabase(use: (url: string) => Promise<number>): Promise<number> {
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

function run(env: NodeJS.ProcessEnv): Promise<number> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, { env, stdio: 'inherit' });
		child.on('error', reject);
		child.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
	});
}
