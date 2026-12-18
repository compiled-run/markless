import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { CHANGES_PATH } from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// Timed work the app owns, with no scheduling name in the framework: a plain timer from the app's own Nitro plugin
// on Node, the app's own Durable Object alarm on a Worker. Each calls the app's own POST route, and an open page
// hears that write on the one changes hub every page connects to.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const wrangler = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const roots: string[] = [];
const stops: Array<() => Promise<unknown>> = [];
let workerOrigin = '';
type Tokens = { route: { module: string; isolate: string }; object: { module: string; isolate: string } | null };

afterAll(async () => {
	for (const stop of stops) await stop();
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function app(nitro: Record<string, unknown>): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-own-timer-signal-')));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/own-timer-signal-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root, nitro });
	return root;
}

function listen(origin: string) {
	let text = '';
	const req = request(`${origin}${CHANGES_PATH}?viewer=timer`, { headers: { accept: 'text/event-stream' } }, (response) =>
		response.on('data', (chunk: Buffer) => (text += chunk.toString())),
	);
	req.end();
	return { versions: () => [...text.matchAll(/^data: (.*)$/gm)].map((match) => match[1]!), close: () => req.destroy() };
}

async function expectTimedWriteHeard(origin: string) {
	const listener = listen(origin);
	try {
		await vi.waitFor(() => expect(listener.versions()).toHaveLength(1));
		const armed = await fetch(`${origin}/api/arm`, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } });
		expect(armed.status).toBe(200);
		// The arm request is a write too; the timer's own write comes after it.
		await vi.waitFor(() => expect(listener.versions().length).toBeGreaterThanOrEqual(3), { timeout: 5_000 });
		for (const version of listener.versions()) expect(version).toMatch(/^\{"v":"[0-9a-f]{8}","at":\d+\}$/);
		const page = await (await fetch(origin)).text();
		expect(page).toMatch(/data-ticks[^>]*>1</);
	} finally {
		listener.close();
	}
}

describe('a built Node server', () => {
	test('a write the app’s own timer makes reaches an open page through the one hub', async () => {
		const root = await app({});
		const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
		stops.push(() => server.close());
		await expectTimedWriteHeard(server.origin);
	}, 240_000);
});

describe('a Worker under wrangler dev', () => {
	test('the app declares its own Durable Object beside the router’s, importing a module the routes share, and its alarm’s write reaches an open page', async () => {
		const root = await app({ preset: 'cloudflare-module', compatibilityDate: '2026-10-01' });
		const config = JSON.parse(await readFile(join(root, '.output/server/wrangler.json'), 'utf8')) as {
			durable_objects?: { bindings?: { name: string; class_name: string }[] };
		};
		expect(config.durable_objects?.bindings).toEqual([
			{ name: 'CLOCK', class_name: 'Clock' },
			{ name: 'MARKLESS_COORDINATOR_CHANGES', class_name: 'MarklessCoordinatorChanges' },
		]);
		const child: ChildProcess = spawn(
			wrangler,
			['dev', '--config', join(root, '.output/server/wrangler.json'), '--persist-to', join(root, '.wrangler-state'), '--ip', '127.0.0.1', '--port', '0', '--inspector-port', '0', '--show-interactive-dev-session=false'],
			{ cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] },
		);
		stops.push(async () => {
			if (child.exitCode !== null || child.signalCode !== null) return;
			const exited = new Promise((done) => child.once('exit', done));
			child.kill();
			await exited;
		});
		const origin = await new Promise<string>((ready, fail) => {
			let output = '';
			const read = (chunk: Buffer) => {
				output += chunk.toString();
				const listening = /Ready on (http:\/\/\S+)/.exec(output);
				if (listening) ready(listening[1]!);
			};
			child.stdout!.on('data', read);
			child.stderr!.on('data', read);
			child.once('exit', (code) => fail(new Error(`wrangler dev exited (${code}):\n${output}`)));
		});
		await expectTimedWriteHeard(origin);
		workerOrigin = origin;
	}, 240_000);

	test('the app’s own object runs in the isolate of the routes that call it', async () => {
		const answer = (await (await fetch(`${workerOrigin}/api/tokens`)).json()) as Tokens;
		expect(answer.object?.isolate).toBe(answer.route.isolate);
	});

	// The router routes an app's Nitro plugins through the page server's copy of each module, but not exports.cloudflare.ts.
	test.fails('the app’s own object reads the page server’s copy of an app module, not one of its own', async () => {
		const answer = (await (await fetch(`${workerOrigin}/api/tokens`)).json()) as Tokens;
		expect(answer.object?.module).toBe(answer.route.module);
	});
});
