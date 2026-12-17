import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
	ANSWERS_NONE,
	ANSWERS_PARAM,
	CHANGES_META_NAME,
	CHANGES_PATH,
	type ChangesSignal,
	type ChangesStamp,
} from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

/** The address the opener asks at: the page itself, with the version it heard and the digests it holds, sorted. */
function answersAddress(page: string, held: Readonly<Record<string, string>> = {}, version = ANSWERS_NONE): string {
	const names = Object.keys(held).sort();
	const digests = names.length
		? btoa(JSON.stringify(names.map((name) => [name, held[name]])))
				.replace(/\+/g, '-')
				.replace(/\//g, '_')
				.replace(/=+$/, '')
		: ANSWERS_NONE;
	return `${page}${page.includes('?') ? '&' : '?'}${ANSWERS_PARAM}=${version}.${digests}`;
}

// An app with neither a data tool nor in-process state: its page reads a service over the network, which says nothing
// of what it holds, so the page carries no tokens and every write signals without naming anything.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let built: BuiltServer | undefined;
let service: Server | undefined;
let degrees = 10;

beforeAll(async () => {
	service = createServer((incoming, outgoing) => {
		if (incoming.method === 'POST') degrees += 1;
		outgoing.setHeader('content-type', 'application/json');
		outgoing.end(JSON.stringify({ degrees }));
	});
	await new Promise<void>((done) => service!.listen(0, '127.0.0.1', done));
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-changes-plain-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/changes-plain-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['bundler', 'core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root });
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: {
			PATH: process.env.PATH,
			HOST: '127.0.0.1',
			FORECAST_URL: `http://127.0.0.1:${(service.address() as AddressInfo).port}`,
		},
	});
	await fetch(`${built.origin}/forecast`);
}, 240_000);

afterAll(async () => {
	await built?.close();
	await new Promise((done) => service?.close(done));
	if (root) await rm(root, { recursive: true, force: true });
});

const settle = () => new Promise((done) => setTimeout(done, 400));

async function stampOf(path: string): Promise<ChangesStamp | undefined> {
	const html = await (await fetch(`${built!.origin}${path}`)).text();
	const content = new RegExp(`<meta name="${CHANGES_META_NAME}" content="([^"]*)"`).exec(
		html,
	)?.[1];
	return content === undefined
		? undefined
		: (JSON.parse(content.replace(/&quot;/g, '"').replace(/&amp;/g, '&')) as ChangesStamp);
}

function listen(): Promise<{ readonly signals: ChangesSignal[]; close(): void }> {
	return new Promise((done, fail) => {
		const signals: ChangesSignal[] = [];
		let buffer = '';
		const req = request(
			`${built!.origin}${CHANGES_PATH}?viewer=plain`,
			{ headers: { accept: 'text/event-stream' } },
			(response) => {
				response.on('data', (chunk: Buffer) => {
					buffer += chunk.toString();
					let cut: number;
					while ((cut = buffer.indexOf('\n\n')) >= 0) {
						const data = buffer
							.slice(0, cut)
							.split('\n')
							.find((line) => line.startsWith('data: '))
							?.slice(6);
						buffer = buffer.slice(cut + 2);
						if (data) signals.push(JSON.parse(data) as ChangesSignal);
					}
				});
				done({ signals, close: () => req.destroy() });
			},
		);
		req.on('error', fail);
		req.end();
	});
}

test('a page that reads a service carries no tokens, and a write to the service makes it ask and see the new value', async () => {
	const stamp = await stampOf('/forecast');
	expect(stamp?.t).toBeUndefined();
	const connection = await listen();
	await settle();
	expect((await fetch(`${built!.origin}/api/report`, { method: 'POST' })).status).toBe(204);
	await settle();
	connection.close();
	const signal = connection.signals.at(-1)!;
	expect(signal.t).toBeUndefined();
	expect(Object.keys(signal).sort()).toEqual(['v', 'w']);
	const asked = await fetch(`${built!.origin}${answersAddress('/forecast', stamp!.held)}`, {
		headers: { 'sec-fetch-site': 'same-origin' },
	});
	expect(asked.status).toBe(200);
	expect(JSON.stringify(await asked.json())).toContain(String(degrees));
});

test('a page with no loaded value carries no changes stamp', async () => {
	expect(await stampOf('/about')).toBeUndefined();
});
