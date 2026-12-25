import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const clustersDirectory = join(tmpdir(), '{{packageName}}-postgres');

export type PostgresServer = { serverUrl: string; stop(): Promise<void> };

export function isAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error instanceof Error && 'code' in error && error.code === 'EPERM';
	}
}

export async function startServer(): Promise<PostgresServer> {
	const givenUrl = process.env.TEST_POSTGRES_URL;
	if (givenUrl) return { serverUrl: givenUrl, stop: async () => {} };
	return await startCluster();
}

async function startCluster(): Promise<PostgresServer> {
	const binaries = await findPostgresBinaries();
	await removeDeadClusters(binaries);
	const directory = join(clustersDirectory, String(process.pid));
	const data = join(directory, 'data');
	await mkdir(directory, { recursive: true });
	await run(join(binaries, 'initdb'), [
		'-D',
		data,
		'-U',
		'postgres',
		'-A',
		'trust',
		'-E',
		'UTF8',
		'--locale=C',
		'--no-sync',
	]);
	const port = await freePort();
	const options = `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off -c max_connections=200`;
	await run(join(binaries, 'pg_ctl'), [
		'start',
		'-w',
		'-D',
		data,
		'-l',
		join(directory, 'server.log'),
		'-o',
		options,
	]);
	return {
		serverUrl: `postgres://postgres@127.0.0.1:${port}`,
		async stop() {
			await run(join(binaries, 'pg_ctl'), ['stop', '-w', '-D', data, '-m', 'fast']);
			await rm(directory, { recursive: true, force: true });
		},
	};
}

async function removeDeadClusters(binaries: string) {
	if (!existsSync(clustersDirectory)) return;
	for (const entry of await readdir(clustersDirectory)) {
		if (isAlive(Number(entry))) continue;
		const directory = join(clustersDirectory, entry);
		const data = join(directory, 'data');
		if (existsSync(join(data, 'postmaster.pid'))) {
			await run(join(binaries, 'pg_ctl'), [
				'stop',
				'-w',
				'-D',
				data,
				'-m',
				'immediate',
			]).catch(() => {});
		}
		await rm(directory, { recursive: true, force: true });
	}
}

async function findPostgresBinaries(): Promise<string> {
	const fromPgConfig = await run('pg_config', ['--bindir']).then(
		(result) => result.stdout.trim(),
		() => undefined,
	);
	const candidates = [
		process.env.PG_BIN,
		fromPgConfig,
		...(process.env.PATH ?? '').split(delimiter),
	];
	const found = candidates.find(
		(directory) =>
			directory &&
			existsSync(join(directory, 'initdb')) &&
			existsSync(join(directory, 'pg_ctl')),
	);
	if (!found) {
		throw new Error(
			'This app needs the PostgreSQL programs initdb and pg_ctl for typecheck, build and test: brew install postgresql@17, or apt install postgresql and set PG_BIN=/usr/lib/postgresql/<version>/bin, or set TEST_POSTGRES_URL to a server you run',
		);
	}
	return found;
}

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.on('error', reject);
		server.listen(0, '127.0.0.1', () => {
			const address = server.address();
			const port = typeof address === 'object' && address ? address.port : 0;
			server.close(() => resolve(port));
		});
	});
}
