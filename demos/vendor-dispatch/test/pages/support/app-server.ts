import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { resolve } from 'node:path';

export type AppServer = {
	readonly url: string;
	stop(): Promise<void>;
};

const serverEntry = resolve(import.meta.dirname, '../../../.output/server/index.mjs');

export async function startApp(environment = process.env): Promise<AppServer> {
	const port = await freePort();
	const server = spawn(process.execPath, [serverEntry], {
		env: { ...environment, HOST: '127.0.0.1', PORT: String(port) },
		stdio: 'inherit',
	});
	const url = `http://127.0.0.1:${port}`;
	await answering(url, server);
	return {
		url,
		async stop() {
			server.kill();
			await once(server, 'exit');
		},
	};
}

async function freePort(): Promise<number> {
	const probe = createServer();
	probe.listen(0, '127.0.0.1');
	await once(probe, 'listening');
	const address = probe.address();
	probe.close();
	if (address === null || typeof address === 'string') throw new Error('No port was given');
	return address.port;
}

async function answering(url: string, server: ChildProcess) {
	while (server.exitCode === null) {
		const response = await fetch(`${url}/api/sites`).catch(() => null);
		if (response?.ok) return;
		await new Promise((done) => setTimeout(done, 50));
	}
	throw new Error(`The app server exited with code ${server.exitCode}`);
}
