import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A feature's coordinator, contributed by a plugin the way a framework feature adds its own: one instance for the whole app,
// a Durable Object under wrangler's local Workers runtime and an object in the server's memory on Node.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const wrangler = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const roots: string[] = [];
const stops: Array<() => unknown> = [];

afterAll(async () => {
	for (const stop of stops) await stop();
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

const COUNTER = `export default class Counter {
	constructor(place) {
		this.place = place;
	}
	async bump() {
		const count = ((await this.place.storage.get('count')) ?? 0) + 1;
		await this.place.storage.put('count', count);
		return count;
	}
	async wakeIn(ms) {
		await this.place.setAlarm(Date.now() + ms);
	}
	async alarm() {
		await this.place.storage.put('woken', ((await this.place.storage.get('woken')) ?? 0) + 1);
	}
	async woken() {
		return (await this.place.storage.get('woken')) ?? 0;
	}
}
`;

// Arms its alarm when it is made: it is woken with no request only if the server made it at start.
const BOOT = `export default class Boot {
	constructor(place) {
		this.place = place;
		void place.setAlarm(Date.now() + 100);
	}
	async alarm() {
		await this.place.storage.put('booted', true);
	}
	async booted() {
		return (await this.place.storage.get('booted')) ?? false;
	}
}
`;

const route = (call: string, name = 'counter') =>
	`import { coordinator } from 'virtual:markless-router/coordinators';\n\nexport default async function handler() {\n\treturn new Response(String(await coordinator('${name}').call(${call})));\n}\n`;

async function app(contribute: boolean): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-coordinators-'));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/prerender-app'), root, { recursive: true });
	await writeFile(
		join(root, 'package.json'),
		'{ "name": "markless-coordinators-test", "private": true, "type": "module" }\n',
	);
	await writeFile(join(root, 'wrangler.json'), '{ "name": "markless-coordinators-test" }\n');
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	if (!contribute) return root;
	await mkdir(join(root, 'coordinator'));
	await writeFile(join(root, 'coordinator/counter.js'), COUNTER);
	await mkdir(join(root, 'api'));
	await writeFile(join(root, 'api/bump.ts'), route("'bump'"));
	await writeFile(join(root, 'api/wake.ts'), route("'wakeIn', 200"));
	await writeFile(join(root, 'api/woken.ts'), route("'woken'"));
	await writeFile(join(root, 'coordinator/boot.js'), BOOT);
	await writeFile(join(root, 'api/booted.ts'), route("'booted'", 'boot'));
	await writeFile(
		join(root, 'vite.config.ts'),
		[
			"import { markless } from '@markless/core/vite';",
			"import { router } from '@markless/router/vite';",
			'',
			'export default {',
			'\tplugins: [',
			'\t\tmarkless(),',
			'\t\trouter(),',
			'\t\t{',
			"\t\t\tname: 'counter-feature',",
			'\t\t\tconfigResolved(config) {',
			"\t\t\t\tconst coordinators = config.plugins.find((plugin) => plugin.name === 'markless-router:coordinators');",
			`\t\t\t\tcoordinators.api.add({ name: 'counter', module: ${JSON.stringify(join(root, 'coordinator/counter.js'))} });`,
			`\t\t\t\tcoordinators.api.add({ name: 'boot', module: ${JSON.stringify(join(root, 'coordinator/boot.js'))} });`,
			'\t\t\t},',
			'\t\t},',
			'\t],',
			'};',
			'',
		].join('\n'),
	);
	return root;
}

const cloudflare = { preset: 'cloudflare-module', compatibilityDate: '2026-10-01' };

function startWrangler(root: string): Promise<string> {
	const child: ChildProcess = spawn(
		wrangler,
		[
			'dev',
			'--config',
			join(root, '.output/server/wrangler.json'),
			'--ip',
			'127.0.0.1',
			'--port',
			'0',
			'--inspector-port',
			'0',
			'--show-interactive-dev-session=false',
		],
		{
			cwd: root,
			env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' },
			stdio: ['ignore', 'pipe', 'pipe'],
		},
	);
	stops.push(() => child.kill());
	let output = '';
	return new Promise((ready, fail) => {
		const read = (chunk: Buffer) => {
			output += chunk.toString();
			const listening = /Ready on (http:\/\/\S+)/.exec(output);
			if (listening) ready(listening[1]!);
		};
		child.stdout!.on('data', read);
		child.stderr!.on('data', read);
		child.once('exit', (code) => fail(new Error(`wrangler dev exited (${code}):\n${output}`)));
	});
}

const text = async (origin: string, path: string) => {
	const response = await fetch(new URL(path, origin));
	expect(response.status, path).toBe(200);
	return response.text();
};

async function provesOneCoordinator(origin: string) {
	expect([await text(origin, '/api/bump'), await text(origin, '/api/bump')]).toEqual(['1', '2']);
	expect(await text(origin, '/api/woken')).toBe('0');
	await text(origin, '/api/wake');
	await vi.waitFor(async () => expect(await text(origin, '/api/woken')).toBe('1'), {
		timeout: 10_000,
		interval: 100,
	});
}

test('a Worker build exports a Durable Object per coordinator and declares its binding and migration once', async () => {
	const root = await app(true);
	await buildFixture({ root, configFile: join(root, 'vite.config.ts'), nitro: cloudflare });
	const config = JSON.parse(await readFile(join(root, '.output/server/wrangler.json'), 'utf8'));
	expect(config.durable_objects).toEqual({
		bindings: [
			{ name: 'MARKLESS_COORDINATOR_COUNTER', class_name: 'MarklessCoordinatorCounter' },
			{ name: 'MARKLESS_COORDINATOR_BOOT', class_name: 'MarklessCoordinatorBoot' },
		],
	});
	expect(config.migrations).toEqual([
		{ tag: 'markless-counter-v1', new_sqlite_classes: ['MarklessCoordinatorCounter'] },
		{ tag: 'markless-boot-v1', new_sqlite_classes: ['MarklessCoordinatorBoot'] },
	]);
	expect(await readFile(join(root, '.output/server/index.mjs'), 'utf8')).toMatch(
		/export \{[^}]*\bMarklessCoordinatorCounter\b/,
	);
	await provesOneCoordinator(await startWrangler(root));
}, 240_000);

test('a Node build keeps the coordinator in the server process and makes it when the server starts', async () => {
	const root = await app(true);
	await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	stops.push(() => server.close());
	// Its alarm fired before any request reached it.
	await new Promise((done) => setTimeout(done, 600));
	expect(await text(server.origin, '/api/booted')).toBe('true');
	await provesOneCoordinator(server.origin);
}, 240_000);

test('a build for a host with no single place to keep a coordinator fails and names the targets that have one', async () => {
	const root = await app(true);
	await expect(
		buildFixture({
			root,
			configFile: join(root, 'vite.config.ts'),
			nitro: { preset: 'vercel' },
		}),
	).rejects.toThrow(
		/needs one "counter", "boot" coordinator for all its requests, and the vercel target has no single place to keep it/,
	);
}, 240_000);

test('a Worker build of an app with no coordinator declares no object and exports none', async () => {
	const root = await app(false);
	await buildFixture({ root, nitro: cloudflare });
	const config = JSON.parse(await readFile(join(root, '.output/server/wrangler.json'), 'utf8'));
	expect(config.durable_objects).toBeUndefined();
	expect(config.migrations).toBeUndefined();
	expect(await readFile(join(root, '.output/server/index.mjs'), 'utf8')).not.toContain(
		'Coordinator',
	);
}, 240_000);
