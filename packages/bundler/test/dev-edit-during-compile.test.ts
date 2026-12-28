import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createServer, type HotPayload, type Plugin, type ViteDevServer } from 'vite';
import { markless } from '../src/vite/index.ts';
import { fixtureSsrHost } from '../fixtures/vite-ssr/src/dev-server.ts';
import { marklessSourceAliases } from './helpers.ts';

// A dev server start, two SSR renders and an HMR pass took up to 6.8 s at load average 90.
vi.setConfig({ testTimeout: 30_000 });

const repo = resolve(import.meta.dirname, '../../..');
const cleanupRoots: string[] = [];
const startedServers: Promise<ViteDevServer>[] = [];
afterEach(async () => {
	await Promise.all(
		startedServers.splice(0).map((started) =>
			started.then(
				(server) => server.close(),
				() => undefined,
			),
		),
	);
	await Promise.all(
		cleanupRoots.splice(0).map((path) => rm(path, { force: true, recursive: true })),
	);
});

const button = '\t\t<button data-child-button onClick={() => clicks++}>{clicks}</button>\n';
const missButton = '\t\t<em data-miss onClick={() => misses++}>miss</em>\n';
const twiceImport = "import { twice } from './twice.ts';\n";

function childSource(options: { button?: string; extra?: string; imports?: string } = {}) {
	return (
		"import { state } from '@markless/core';\n" +
		"import { Badge } from './badge.tsui';\n" +
		(options.imports ?? '') +
		'\nexport function Child({ label }) @{\n' +
		'\tlet clicks = state(0);\n\tlet misses = state(0);\n\n' +
		'\t<section data-child>\n\t\t<p>{label}</p>\n\t\t<Badge />\n' +
		(options.button ?? button) +
		(options.extra ?? '') +
		'\t\t<output>{misses}</output>\n\t</section>\n}\n'
	);
}

const handlerAdded = childSource({ extra: missButton });
const importAdded = childSource({
	button: button.replace('clicks++', 'clicks = twice(clicks)'),
	imports: twiceImport,
});
const importAndHandlerAdded = childSource({
	button: button.replace('clicks++', 'clicks = twice(clicks)'),
	extra: missButton,
	imports: twiceImport,
});

type CompileRequester = 'client symbols module' | 'client source module' | 'server render';

describe('adding a handler to a .tsui source while a compile of the old text is running', () => {
	test.each<CompileRequester>(['client symbols module', 'client source module', 'server render'])(
		'serves one generation of symbol claims under a %s compile',
		async (requester) => {
			await expectEditServedWhileCompiling(requester, [handlerAdded]);
		},
	);

	test('serves the last of two quick edits', async () => {
		await expectEditServedWhileCompiling('client symbols module', [
			importAdded,
			importAndHandlerAdded,
		]);
	});
});

async function expectEditServedWhileCompiling(
	requester: CompileRequester,
	sources: readonly string[],
) {
	const fixture = await createFixture();
	const environment = requester === 'server render' ? 'ssr' : 'client';
	const badgeGate = holdFirstTransform(fixture.badge, environment);
	const plugins = markless();
	const invalidation = releaseAfterInvalidation(plugins[0]!, badgeGate.release);
	const server = await startServer(fixture.root, fixture.entry, [badgeGate.plugin, ...plugins]);
	const reloaded = editDrivenReload(server, fixture.root);

	const staleCompile =
		requester === 'server render'
			? requestHtml(server)
			: server.environments.client.transformRequest(
					requester === 'client symbols module'
						? '/src/child.tsui?markless-symbols'
						: '/src/child.tsui',
				);
	// A compile that started before the edit may fail or serve the old page; only what follows the edit is checked.
	staleCompile.catch(() => undefined);
	await badgeGate.held;

	for (const source of sources) {
		await writeFile(fixture.child, source);
		server.watcher.emit('change', fixture.child);
	}
	await invalidation.started;
	await reloaded;
	await staleCompile.catch(() => undefined);

	const html = await requestHtml(server);
	expect(html.status).toBe(200);
	expect(html.body).toContain('data-miss');
	for (const url of [
		'/src/child.tsui?markless-symbols',
		'/src/child.tsui',
		'/src/root.tsui',
		'/src/root.tsui?markless-symbols',
	]) {
		await expect(server.environments.client.transformRequest(url)).resolves.toBeTruthy();
	}
	expect((await requestHtml(server)).status).toBe(200);
}

// Holds the first transform of `file` in one environment, so the compile linking it stays running.
function holdFirstTransform(file: string, environment: string) {
	let release!: () => void;
	const released = new Promise<void>((resolve) => (release = resolve));
	let markHeld!: () => void;
	const held = new Promise<void>((resolve) => (markHeld = resolve));
	let armed = true;
	const plugin: Plugin = {
		name: 'test-hold-first-transform',
		enforce: 'pre',
		async transform(_code, id) {
			if (!armed || this.environment.name !== environment || id !== file) return;
			armed = false;
			markHeld();
			await released;
		},
	};
	return { plugin, held, release };
}

// Releases the held compile once the edit's invalidation has finished, or once it has
// waited long enough that it can only be waiting on the held compile itself.
function releaseAfterInvalidation(plugin: { api?: unknown }, release: () => void) {
	const api = plugin.api as {
		invalidateGeneratedModules: (...args: unknown[]) => unknown;
	};
	const invalidate = api.invalidateGeneratedModules;
	let markStarted!: () => void;
	const started = new Promise<void>((resolve) => (markStarted = resolve));
	api.invalidateGeneratedModules = (...args: unknown[]) => {
		markStarted();
		const result = Promise.resolve(invalidate(...args));
		const waited = setTimeout(release, 500);
		void result.finally(() => {
			clearTimeout(waited);
			release();
		});
		return result;
	};
	return { started };
}

async function createFixture() {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-edit-during-compile-')));
	cleanupRoots.push(root);
	const src = join(root, 'src');
	await mkdir(src, { recursive: true });
	await writeFile(join(root, 'index.html'), '<html><head></head><body></body></html>');
	const badge = join(src, 'badge.tsui');
	await writeFile(badge, 'export function Badge() @{\n\t<b>badge</b>\n}\n');
	await writeFile(
		join(src, 'twice.ts'),
		'export function twice(value: number) {\n\treturn value * 2;\n}\n',
	);
	const child = join(src, 'child.tsui');
	await writeFile(child, childSource());
	const entry = join(src, 'root.tsui');
	await writeFile(
		entry,
		"import { state } from '@markless/core';\nimport { Child } from './child.tsui';\n\n" +
			'export function App() @{\n\tlet count = state(0);\n\n' +
			'\t<main>\n\t\t<button data-counter onClick={() => count++}>{count}</button>\n' +
			'\t\t<Child label="child" />\n\t</main>\n}\n',
	);
	return { badge, child, entry, root };
}

function startServer(root: string, entry: string, plugins: Plugin[]) {
	const started = createServer({
		configFile: false,
		mode: 'ssr',
		root,
		environments: { ssr: { build: { rolldownOptions: { input: entry } } } },
		plugins: [...plugins, fixtureSsrHost()],
		resolve: { alias: marklessSourceAliases(repo) },
		server: { hmr: true, middlewareMode: true, ws: false, watch: null },
	});
	startedServers.push(started);
	return started;
}

async function requestHtml(server: ViteDevServer) {
	const response = await server.environments.ssr.dispatchFetch(
		new Request('http://markless.test/', { headers: { accept: 'text/html' } }),
	);
	return { status: response.status, body: await response.text() };
}

// The reload follows a whole compile, so it has the test's own time limit and no shorter one.
function editDrivenReload({ environments }: ViteDevServer, fixtureRoot: string): Promise<void> {
	const { hot } = environments.client;
	const send = hot.send.bind(hot) as (...args: unknown[]) => void;
	return new Promise((reloaded) => {
		vi.spyOn(hot, 'send').mockImplementation((...args: unknown[]) => {
			send(...args);
			const message = args[0] as HotPayload;
			if (
				message.type === 'full-reload' &&
				typeof message.triggeredBy === 'string' &&
				message.triggeredBy.startsWith(fixtureRoot)
			)
				reloaded();
		});
	});
}
