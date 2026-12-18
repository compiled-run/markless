import { spawn, type ChildProcess } from 'node:child_process';
import {
	cp,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { MARKLESS_BUILD_PREFIX } from '@markless/bundler/rolldown';
import {
	cloudflareModule,
	cloudflareNodeBuildsPlugin,
	cloudflareWorkerTrimPlugin,
	pruneRenderedPages,
	SHARED_IO_MESSAGE,
	workerFirstPatterns,
} from '../../src/vite/nitro-cloudflare.ts';
import { ANSWERS_NONE, ANSWERS_PATH_PREFIX, CHANGES_PATH } from '../../src/changes.ts';
import { FRAGMENT_PATH_PREFIX } from '../../src/vite/fragment-navigation.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A Nitro `cloudflare-module` build served by wrangler's local workerd, which applies Workers static
// assets routing: a request that names an asset file never runs the Worker, so it is free.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const wrangler = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const SERVED_FROM_ASSETS = '<!--served from the uploaded file-->';
let root = '';
let origin = '';
let worker: ChildProcess | undefined;
let workerLog = '';

// Stylesheets the pages import: intro's only a prerendered page uses, held's only a runtime page, shared both kinds.
const SHEET_MARKS = {
	intro: 'prerendered-intro-sheet',
	held: 'runtime-held-sheet',
	shared: 'runtime-shared-sheet',
};

const heldAnswers: ServerResponse[] = [];
let holding = false;
const gate = createServer((_request, response) => {
	if (holding) heldAnswers.push(response);
	else response.end();
});
const releaseGate = () => {
	holding = false;
	for (const response of heldAnswers.splice(0)) response.end();
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-cloudflare-'));
	await cp(resolve(import.meta.dirname, '../fixtures/prerender-app'), root, { recursive: true });
	await new Promise<void>((listening) => gate.listen(0, '127.0.0.1', listening));
	const gateUrl = `http://127.0.0.1:${(gate.address() as AddressInfo).port}/`;
	await mkdir(join(root, 'pages/docs'), { recursive: true });
	await mkdir(join(root, 'styles'), { recursive: true });
	for (const [name, mark] of Object.entries(SHEET_MARKS))
		await writeFile(join(root, `styles/${name}.css`), `.${name} { --sheet: ${mark}; }\n`);
	await writeFile(
		join(root, 'pages/docs/intro.tsrx'),
		'import \'../../styles/intro.css\';\nimport \'../../styles/shared.css\';\n\nexport default function Intro() @{\n\t<main data-page="intro" class="intro shared">Prerendered intro</main>\n}\n',
	);
	await mkdir(join(root, 'pages/live'), { recursive: true });
	await writeFile(
		join(root, 'pages/live/[id].tsrx'),
		'import \'../../styles/shared.css\';\n\nexport default function Live() @{\n\t<main data-page="live" class="shared">Live page</main>\n}\n',
	);
	await writeFile(
		join(root, 'pages/held.tsrx'),
		[
			"import { computed } from '@markless/core';",
			"import '../styles/held.css';",
			"import '../styles/shared.css';",
			'',
			'export default function Held() @{',
			'\tconst report = computed(async () => {',
			`\t\tawait fetch(${JSON.stringify(gateUrl)});`,
			"\t\treturn { text: 'report ready' };",
			'\t});',
			'',
			'\t<main data-page="held" class="held shared">',
			'\t\t@try {',
			'\t\t\t<p data-settled>{report.text}</p>',
			'\t\t} @pending {',
			'\t\t\t<p data-pending>loading report</p>',
			'\t\t} @catch {',
			'\t\t\t<p data-failed>report failed</p>',
			'\t\t}',
			'\t</main>',
			'}',
		].join('\n'),
	);
	await writeFile(
		join(root, 'package.json'),
		'{ "name": "markless-cloudflare-test", "private": true }\n',
	);
	// An app that names its own version binding: the edge cache keys on that one.
	await writeFile(
		join(root, 'wrangler.json'),
		JSON.stringify({
			version_metadata: { binding: 'APP_VERSION' },
			vars: { GREETING: 'hello from a binding' },
		}),
	);
	// Keeps the first request's response body at module level, as a module-level database pool keeps its sockets.
	await mkdir(join(root, 'api'), { recursive: true });
	await writeFile(
		join(root, 'api/shared-body.ts'),
		[
			'let kept: ReadableStream<Uint8Array> | null = null;',
			'export default async function sharedBody() {',
			'\tif (!kept) {',
			`\t\tkept = (await fetch(${JSON.stringify(gateUrl)})).body;`,
			"\t\treturn new Response('kept');",
			'\t}',
			'\tawait kept.getReader().read();',
			"\treturn new Response('read');",
			'}',
		].join('\n'),
	);
	await mkdir(join(root, 'lib'), { recursive: true });
	await writeFile(
		join(root, 'lib/greeting.ts'),
		"import { env } from 'cloudflare:workers';\nexport const greeting = (): string => (env as { GREETING: string }).GREETING;\n",
	);
	// The page loads it the way the data guide shows: the server half imports it, the browser half fetches.
	await writeFile(
		join(root, 'lib/load-greeting.ts'),
		[
			'export async function loadGreeting(): Promise<string> {',
			'\tif (import.meta.env.SSR) {',
			"\t\tconst { greeting } = await import('./greeting.ts');",
			'\t\treturn greeting();',
			'\t}',
			"\tconst response = await fetch('/api/greeting');",
			'\treturn ((await response.json()) as { greeting: string }).greeting;',
			'}',
		].join('\n'),
	);
	await writeFile(
		join(root, 'pages/greeting.tsrx'),
		[
			"import { computed } from '@markless/core';",
			"import { loadGreeting } from '../lib/load-greeting.ts';",
			'',
			'export default function Greeting() @{',
			'\tconst greeting = computed(async () => ({ text: await loadGreeting() }));',
			'',
			'\t<main data-page="greeting">',
			'\t\t@try {',
			'\t\t\t<p>{greeting.text}</p>',
			'\t\t} @pending {',
			'\t\t\t<p>loading greeting</p>',
			'\t\t}',
			'\t</main>',
			'}',
		].join('\n'),
	);
	// Like unicorn-magic: its default build, for runtimes without Node's APIs, lacks what its Node build exports.
	const nodeOnly = join(root, 'node_modules/node-build-only');
	await mkdir(nodeOnly, { recursive: true });
	await writeFile(
		join(nodeOnly, 'package.json'),
		JSON.stringify({
			name: 'node-build-only',
			type: 'module',
			exports: { node: { import: './node.js' }, default: { import: './default.js' } },
		}),
	);
	await writeFile(
		join(nodeOnly, 'node.js'),
		"import { fileURLToPath } from 'node:url';\nexport const toPath = (url) => fileURLToPath(url);\n",
	);
	await writeFile(join(nodeOnly, 'default.js'), 'export const other = 1;\n');
	await mkdir(join(root, 'api'), { recursive: true });
	// Each answer counts itself, so an answer from the edge cache shows the count of the one it stored.
	await writeFile(
		join(root, 'api/counted.ts'),
		[
			'let answers = 0;',
			'export default (event) => {',
			'\tanswers++;',
			"\tconst headers = { 'cache-control': 'public, max-age=0, s-maxage=600', 'x-answers': String(answers) };",
			"\tif (event.url.searchParams.has('session')) headers['set-cookie'] = 'sid=1';",
			"\tif (event.url.searchParams.has('lang')) headers.vary = 'Accept-Language';",
			"\tif (event.url.searchParams.has('visitor')) headers.vary = 'Cookie, Authorization';",
			"\tif (event.url.searchParams.has('empty')) return new Response(null, { status: 204, headers });",
			'\treturn Response.json({ answers }, { headers });',
			'};',
		].join('\n'),
	);
	// A public page whose load counts its runs in this isolate, as a page's loads would cost a database.
	await writeFile(
		join(root, 'pages/board.tsrx'),
		[
			"import { computed } from '@markless/core';",
			"import type { PageProps } from '@markless/router';",
			"import { boardRun } from '../lib/board-runs.ts';",
			'',
			'export default function Board({ http }: PageProps) @{',
			"\thttp.response.headers.set('cache-control', 'public, max-age=0, s-maxage=60');",
			'\tconst board = computed(async () => boardRun());',
			'',
			'\t<main data-page="board">',
			'\t\t@try {',
			'\t\t\t<p data-board>{board.runs}</p>',
			'\t\t} @pending {',
			'\t\t\t<p data-pending>loading</p>',
			'\t\t}',
			'\t</main>',
			'}',
		].join('\n'),
	);
	await mkdir(join(root, 'lib'), { recursive: true });
	await writeFile(
		join(root, 'lib/board-runs.ts'),
		[
			'const counts = ((globalThis as { boardRuns?: { runs: number } }).boardRuns ??= { runs: 0 });',
			'export async function boardRun() {',
			'\tcounts.runs += 1;',
			'\tawait new Promise((resolve) => setTimeout(resolve, 20));',
			'\treturn { runs: counts.runs };',
			'}',
		].join('\n'),
	);
	await writeFile(
		join(root, 'api/board-runs.ts'),
		"export default () => Response.json({ runs: (globalThis as { boardRuns?: { runs: number } }).boardRuns?.runs ?? 0 }, { headers: { 'cache-control': 'no-store' } });\n",
	);
	// Like typescript.js inside ts-morph: CommonJS that reads __filename as it loads.
	const commonjs = join(root, 'node_modules/reads-filename');
	await mkdir(commonjs, { recursive: true });
	await writeFile(
		join(commonjs, 'package.json'),
		JSON.stringify({ name: 'reads-filename', main: 'index.js' }),
	);
	await writeFile(
		join(commonjs, 'index.js'),
		'exports.where = typeof __filename + ":" + typeof __dirname;\n',
	);
	await writeFile(
		join(root, 'api/where.ts'),
		"import { where } from 'reads-filename';\nexport default () => Response.json({ where });\n",
	);
	await mkdir(join(root, 'api'), { recursive: true });
	await writeFile(
		join(root, 'api/greeting.ts'),
		"import { greeting } from '../lib/greeting.ts';\nexport default () => Response.json({ greeting: greeting() });\n",
	);
	await writeFile(
		join(root, 'api/path.ts'),
		"import { toPath } from 'node-build-only';\nexport default () => Response.json({ path: toPath('file:///a/b') });\n",
	);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	const prerendered = ['/', '/guide', '/docs/intro'];
	await buildFixture({
		root,
		nitro: {
			preset: 'cloudflare-module',
			// Nitro defaults to today's date, which the pinned wrangler's workerd refuses once UTC passes its release day.
			compatibilityDate: '2026-10-01',
			compressPublicAssets: { gzip: true, brotli: true },
			routeRules: Object.fromEntries(
				prerendered.flatMap((path) => [
					[path, { prerender: true }],
					[`${FRAGMENT_PATH_PREFIX}${path}`, { prerender: true }],
				]),
			),
		},
	});
	// A response carrying this comment came from the uploaded file, not from the Worker rendering the page again.
	for (const file of await htmlFiles())
		await writeFile(file, (await readFile(file, 'utf8')) + SERVED_FROM_ASSETS);
	origin = await startWrangler(join(root, '.output/server/wrangler.json'));
}, 240_000);

afterAll(async () => {
	worker?.kill();
	releaseGate();
	gate.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function htmlFiles(): Promise<string[]> {
	const publicDir = join(root, '.output/public');
	return (await readdir(publicDir, { recursive: true }))
		.filter((file) => file.endsWith('.html'))
		.map((file) => join(publicDir, file));
}

function startWrangler(config: string): Promise<string> {
	const child = spawn(
		wrangler,
		[
			'dev',
			'--config',
			config,
			'--ip',
			'127.0.0.1',
			'--port',
			'0',
			// wrangler probes 9229 upward for a free inspector port and binds it later, so two at once can pick the same one.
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
	worker = child;
	let output = '';
	return new Promise((ready, fail) => {
		const read = (chunk: Buffer) => {
			output += chunk.toString();
			workerLog += chunk.toString();
			const listening = /Ready on (http:\/\/\S+)/.exec(output);
			if (listening) ready(listening[1]!);
		};
		child.stdout!.on('data', read);
		child.stderr!.on('data', read);
		child.once('exit', (code) => fail(new Error(`wrangler dev exited (${code}):\n${output}`)));
	});
}

// Local workerd holds a compressed stream until it ends; Cloudflare's edge flushes it (measured on workers.dev).
const get = (path: string) =>
	fetch(origin + path, { redirect: 'manual', headers: { 'accept-encoding': 'identity' } });

test("a page and an api route read a binding through the runtime's cloudflare:workers module", async () => {
	const page = await get('/greeting');
	expect(page.status).toBe(200);
	expect(await page.text()).toContain('hello from a binding');
	const api = await get('/api/greeting');
	expect(await api.json()).toEqual({ greeting: 'hello from a binding' });
});

test('a connection kept at module level and used by the next request fails it, and the Worker says once to open the client where it is used', async () => {
	expect(await (await get('/api/shared-body')).text()).toBe('kept');
	expect((await get('/api/shared-body')).status).toBe(500);
	expect((await get('/api/shared-body')).status).toBe(500);
	await vi.waitFor(() => expect(workerLog).toContain(SHARED_IO_MESSAGE));
	expect(workerLog.split(SHARED_IO_MESSAGE)).toHaveLength(2);
});

test('browser code that imports cloudflare:workers fails the build with a message naming the import', async () => {
	const app = await mkdtemp(join(tmpdir(), 'markless-cloudflare-browser-'));
	try {
		await cp(resolve(import.meta.dirname, '../fixtures/prerender-app'), app, {
			recursive: true,
		});
		await writeFile(
			join(app, 'package.json'),
			'{ "name": "markless-cloudflare-browser", "private": true }\n',
		);
		await mkdir(join(app, 'lib'), { recursive: true });
		await writeFile(
			join(app, 'lib/greeting.ts'),
			"import { env } from 'cloudflare:workers';\nexport const greeting = (): string => (env as { GREETING: string }).GREETING;\n",
		);
		await writeFile(
			join(app, 'pages/shout.tsrx'),
			[
				"import { state } from '@markless/core';",
				"import { greeting } from '../lib/greeting.ts';",
				'',
				'export default function Shout() @{',
				"\tlet said = state('');",
				'\t<button onClick={() => (said = greeting())}>{said}</button>',
				'}',
			].join('\n'),
		);
		await mkdir(join(app, 'node_modules/@markless'), { recursive: true });
		for (const pkg of ['core', 'router'])
			await symlink(join(packagesRoot, pkg), join(app, 'node_modules/@markless', pkg), 'dir');
		await symlink(
			resolve(packagesRoot, 'router/node_modules/nitro'),
			join(app, 'node_modules/nitro'),
			'dir',
		);
		const built = buildFixture({
			root: app,
			nitro: { preset: 'cloudflare-module', compatibilityDate: '2026-10-01' },
		});
		await expect(built).rejects.toThrow(
			/"cloudflare:workers" is provided by the deploy target's server runtime, so browser code cannot import it \(imported by .*lib\/greeting\.ts\)/,
		);
	} finally {
		await rm(app, { recursive: true, force: true });
	}
}, 120_000);

test('a prerendered page and its fragment URL are answered from the uploaded files at their own paths, without a redirect', async () => {
	for (const path of ['/', '/guide', '/docs/intro']) {
		for (const url of [path, `${FRAGMENT_PATH_PREFIX}${path}`]) {
			const response = await get(url);
			expect(response.status, url).toBe(200);
			expect(response.headers.get('content-type'), url).toMatch(/^text\/html/);
			expect(await response.text(), url).toContain(SERVED_FROM_ASSETS);
		}
	}
});

test('a page that is not prerendered streams from the Worker, its @pending arm arriving before its data', async () => {
	holding = true;
	const response = await get('/held');
	expect(response.status).toBe(200);
	const reader = response.body!.getReader();
	const decoder = new TextDecoder();
	let firstText = '';
	let all = '';
	for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
		all += decoder.decode(chunk.value, { stream: true });
		if (!firstText && all.includes('loading report')) {
			firstText = all;
			releaseGate();
		}
	}
	expect(firstText).not.toContain('report ready');
	expect(all).toContain('report ready');
	expect(all).not.toContain(SERVED_FROM_ASSETS);
});

test('a client chunk is a static file kept by browsers for a year, and no compressed copy is uploaded beside it', async () => {
	const publicDir = join(root, '.output/public');
	const chunk = (await readdir(join(publicDir, MARKLESS_BUILD_PREFIX))).find((file) =>
		file.endsWith('.js'),
	)!;
	const response = await get(`/${MARKLESS_BUILD_PREFIX}${chunk}`);
	expect(response.status).toBe(200);
	expect(response.headers.get('content-type')).toMatch(/javascript/);
	expect(response.headers.get('cache-control')).toContain('immutable');
	expect(
		Buffer.from(await response.arrayBuffer()).equals(
			await readFile(join(publicDir, MARKLESS_BUILD_PREFIX, chunk)),
		),
	).toBe(true);
	const config = JSON.parse(
		await readFile(join(root, '.output/server/wrangler.json'), 'utf8'),
	) as {
		assets: { run_worker_first?: unknown };
	};
	expect(config.assets.run_worker_first).toBeUndefined();
	const copies = (await readdir(publicDir, { recursive: true })).filter((file) =>
		/\.(?:br|gz|zst)$/.test(file),
	);
	expect(copies).toEqual([]);
});

test('the Worker leaves out the modules of pages it never renders, because every URL of theirs is a prerendered file', async () => {
	const serverDir = join(root, '.output/server');
	const code = await Promise.all(
		(await readdir(serverDir, { recursive: true }))
			.filter((file) => file.endsWith('.mjs'))
			.map((file) => readFile(join(serverDir, file), 'utf8')),
	);
	const shipped = (text: string) => code.some((source) => source.includes(text));
	expect(shipped('Prerendered guide')).toBe(false);
	expect(shipped('Prerendered intro')).toBe(false);
	expect(shipped('loading report')).toBe(true);
	const missing = await get('/no-such-page');
	expect(missing.status).toBe(404);
});

test('the Worker carries the text of only the stylesheets its runtime pages use, each once, and renders them inline', async () => {
	const serverDir = join(root, '.output/server');
	const code = (
		await Promise.all(
			(await readdir(serverDir, { recursive: true }))
				.filter((file) => file.endsWith('.mjs'))
				.map((file) => readFile(join(serverDir, file), 'utf8')),
		)
	).join('\n');
	const copies = (text: string) => code.split(text).length - 1;
	expect(copies(SHEET_MARKS.intro)).toBe(0);
	expect(copies(SHEET_MARKS.held)).toBe(1);
	expect(copies(SHEET_MARKS.shared)).toBe(1);
	releaseGate();
	for (const path of ['/held', '/live/one']) {
		const html = await (await get(path)).text();
		const head = html.slice(0, html.indexOf('</head>'));
		expect(head, path).toMatch(
			new RegExp(`<style data-markless-css="[^"]+">[^<]*${SHEET_MARKS.shared}`),
		);
		expect(head, path).not.toContain('rel="stylesheet"');
	}
	expect(await (await get('/held')).text()).toMatch(
		new RegExp(`<style data-markless-css="[^"]+">[^<]*${SHEET_MARKS.held}`),
	);
});

test('a page whose URL, in either spelling, run_worker_first sends to the Worker keeps its module', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'markless-cloudflare-prune-'));
	try {
		await writeFile(
			join(dir, 'index.mjs'),
			'export const pages = { "/pages/a.tsrx": () => import("./a.mjs"), "/pages/b.tsrx": () => import("./b.mjs") };\n',
		);
		await writeFile(join(dir, 'a.mjs'), 'export default "a";\n');
		await writeFile(join(dir, 'b.mjs'), 'export default "b";\n');
		const prerendered = new Set([
			'/a',
			`${FRAGMENT_PATH_PREFIX}/a`,
			'/b',
			`${FRAGMENT_PATH_PREFIX}/b`,
		]);
		expect(await pruneRenderedPages(dir, prerendered, ['/b/', '!/b/static/*'])).toMatchObject({
			pages: 1,
		});
		expect((await readdir(dir)).toSorted()).toEqual(['b.mjs', 'index.mjs']);
		expect(
			await pruneRenderedPages(dir, prerendered, [
				'/*',
				'!/b',
				'!/b/',
				'!/_markless/fragment/*',
			]),
		).toMatchObject({
			pages: 1,
		});
		expect((await readdir(dir)).toSorted()).toEqual(['index.mjs']);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('pages are left out only when every environment serves prerendered URLs from their files', () => {
	expect(
		workerFirstPatterns({ main: 'index.mjs', assets: { run_worker_first: ['/api/*'] } }),
	).toEqual(['/api/*']);
	expect(
		workerFirstPatterns({
			main: 'index.mjs',
			env: { production: { assets: { run_worker_first: true } } },
		}),
	).toBeUndefined();
	expect(
		workerFirstPatterns({
			main: 'index.mjs',
			env: { staging: { assets: { run_worker_first: ['/x'] } } },
		}),
	).toEqual(['/x']);
	expect(
		workerFirstPatterns({ main: 'index.mjs', assets: { html_handling: 'none' } }),
	).toBeUndefined();
	expect(
		workerFirstPatterns({ main: 'index.mjs', pages_build_output_dir: '..' }),
	).toBeUndefined();
});

test('a dependency with only a Node build and a default one runs its Node build in the Worker', async () => {
	const response = await get('/api/path');
	expect(response.status).toBe(200);
	expect(await response.json()).toEqual({ path: '/a/b' });
});

test('a require of such a package gets its Node require build, an import its Node import build', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'markless-cloudflare-node-'));
	try {
		const pkg = join(dir, 'node_modules/dual');
		await mkdir(pkg, { recursive: true });
		await writeFile(
			join(pkg, 'package.json'),
			JSON.stringify({
				name: 'dual',
				exports: {
					node: { import: './node.mjs', require: './node.cjs' },
					default: './default.js',
				},
			}),
		);
		const hook = cloudflareNodeBuildsPlugin().resolveId as {
			handler: (
				source: string,
				importer: string,
				options: { kind: string },
			) => Promise<string | undefined>;
		};
		const importer = join(dir, 'api.ts');
		const real = await realpath(pkg);
		expect(await hook.handler('dual', importer, { kind: 'import-statement' })).toBe(
			join(real, 'node.mjs'),
		);
		expect(await hook.handler('dual', importer, { kind: 'require-call' })).toBe(
			join(real, 'node.cjs'),
		);
		await writeFile(
			join(dir, 'package.json'),
			JSON.stringify({ name: 'app', exports: { node: './x.js' } }),
		);
		const nested = join(dir, 'node_modules/nested');
		await mkdir(nested, { recursive: true });
		await writeFile(
			join(nested, 'package.json'),
			JSON.stringify({
				name: 'nested',
				exports: {
					node: './node.js',
					import: { workerd: './worker.js', default: './default.js' },
				},
			}),
		);
		expect(
			await hook.handler('nested', importer, { kind: 'import-statement' }),
		).toBeUndefined();
		const split = join(dir, 'node_modules/split');
		await mkdir(split, { recursive: true });
		await writeFile(
			join(split, 'package.json'),
			JSON.stringify({
				name: 'split',
				exports: {
					node: { require: './node.cjs' },
					import: { workerd: './worker.mjs' },
					default: './default.js',
				},
			}),
		);
		expect(await hook.handler('split', importer, { kind: 'require-call' })).toBe(
			join(await realpath(split), 'node.cjs'),
		);
		expect(await hook.handler('split', importer, { kind: 'import-statement' })).toBeUndefined();
		for (const relative of ['./dual', '../dual', '..', '.'])
			expect(
				await hook.handler(relative, join(dir, 'src/api.ts'), { kind: 'import-statement' }),
				relative,
			).toBeUndefined();
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('CommonJS code that reads __filename as it loads runs in the Worker', async () => {
	const response = await get('/api/where');
	expect(response.status).toBe(200);
	expect(await response.json()).toEqual({ where: 'string:string' });
});

test('the Worker carries no list of the uploaded files, which Cloudflare serves before it runs', async () => {
	const serverDir = join(root, '.output/server');
	const code = await Promise.all(
		(await readdir(serverDir, { recursive: true }))
			.filter((file) => file.endsWith('.mjs'))
			.map((file) => readFile(join(serverDir, file), 'utf8')),
	);
	expect(code.some((source) => source.includes('../public/guide.html'))).toBe(false);
	expect((await get('/guide')).status).toBe(200);
	expect((await get('/no-such-page')).status).toBe(404);
});

test('a Pages build, or one whose run_worker_first sends files to the Worker, keeps the list', async () => {
	const plugin = cloudflareWorkerTrimPlugin();
	const resolve = (plugin.resolveId as { handler: (source: string) => string | undefined })
		.handler;
	const setup = (preset: string) =>
		cloudflareModule({ autoSubfolderIndex: false }).setup({
			options: { preset, prerender: {}, output: { serverDir: '/tmp/none' } },
		} as never);
	await setup('cloudflare-pages');
	expect(resolve('#nitro/virtual/public-assets-data')).toBeUndefined();
	await setup('cloudflare-module');
	expect(resolve('#nitro/virtual/public-assets-data')).toBeDefined();
	await cloudflareModule({ autoSubfolderIndex: false }).setup({
		options: {
			preset: 'cloudflare-module',
			prerender: {},
			output: { serverDir: '/tmp/none' },
			cloudflare: { wrangler: { assets: { run_worker_first: ['/*'] } } },
		},
	} as never);
	expect(resolve('#nitro/virtual/public-assets-data')).toBeUndefined();
	const above = await mkdtemp(join(tmpdir(), 'markless-wrangler-above-'));
	await writeFile(join(above, 'wrangler.jsonc'), '{ "assets": { "run_worker_first": true } }');
	await mkdir(join(above, 'app'));
	await cloudflareModule({ autoSubfolderIndex: false }).setup({
		options: {
			preset: 'cloudflare-module',
			rootDir: join(above, 'app'),
			prerender: {},
			output: { serverDir: '/tmp/none' },
		},
	} as never);
	expect(resolve('#nitro/virtual/public-assets-data')).toBeUndefined();
	await rm(above, { recursive: true, force: true });
});

test('a Worker answer marked for shared caches is answered from the edge cache for the same URL, never with a cookie on either side', async () => {
	const answers = async (path: string, init?: RequestInit) =>
		((await (await fetch(origin + path, init)).json()) as { answers: number }).answers;
	const first = await answers('/api/counted?a=1');
	expect(await answers('/api/counted?a=1')).toBe(first);
	expect(await answers('/api/counted?a=2')).toBeGreaterThan(first);
	const fresh = await answers('/api/counted?a=1', { headers: { cookie: 'sid=2' } });
	expect(fresh).toBeGreaterThan(first);
	const varied = await answers('/api/counted?lang=1');
	expect(await answers('/api/counted?lang=1')).toBeGreaterThan(varied);
	const cookie = await answers('/api/counted?session=1');
	expect(await answers('/api/counted?session=1')).toBeGreaterThan(cookie);
});

test('the edge cache keeps an answer that varies only on cookie and authorization for requests carrying neither', async () => {
	const answers = async (path: string, init?: RequestInit) => Number((await fetch(origin + path, init)).headers.get('x-answers'));
	const visitor = await answers('/api/counted?visitor=1');
	expect(await answers('/api/counted?visitor=1')).toBe(visitor);
	expect(await answers('/api/counted?visitor=1', { headers: { cookie: 'sid=3' } })).toBeGreaterThan(visitor);
	expect(await answers('/api/counted?visitor=1', { headers: { authorization: 'Bearer t' } })).toBeGreaterThan(visitor);
	// Cloudflare's cache keeps no 204, which is why a shared "nothing differs" is an empty 200.
	const empty = await answers('/api/counted?empty=1');
	expect(await answers('/api/counted?empty=1')).toBeGreaterThan(empty);
});

test('a public page’s answers address is run once in the Worker and then answered from the edge cache; a cookie gets its own run', async () => {
	const runs = async () => ((await (await fetch(`${origin}/api/board-runs`)).json()) as { runs: number }).runs;
	const address = `${origin}${ANSWERS_PATH_PREFIX}/edgecafe/${ANSWERS_NONE}/board`;
	const before = await runs();
	const asks = await Promise.all(
		Array.from({ length: 100 }, () => fetch(address, { headers: { 'sec-fetch-site': 'same-origin' } })),
	);
	const bodies = await Promise.all(asks.map((asked) => asked.text()));
	expect(new Set(asks.map((asked) => asked.status))).toEqual(new Set([200]));
	expect(new Set(bodies).size).toBe(1);
	expect(asks[0]!.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=60');
	expect(await runs()).toBe(before + 1);
	const later = await fetch(address, { headers: { 'sec-fetch-site': 'same-origin' } });
	expect(await later.text()).toBe(bodies[0]);
	expect(await runs()).toBe(before + 1);
	const signedIn = await fetch(address, { headers: { 'sec-fetch-site': 'same-origin', cookie: 'session=1' } });
	expect(signedIn.headers.get('cache-control')).toBe('private, no-store');
	expect(await signedIn.text()).not.toBe(bodies[0]);
	expect(await runs()).toBe(before + 2);
});

test('the changes connection a Worker holds reads as events, encoded once by the Worker itself', async () => {
	const controller = new AbortController();
	const response = await fetch(`${origin}${CHANGES_PATH}?viewer=worker-page`, {
		headers: { 'sec-fetch-site': 'same-origin', 'accept-encoding': 'gzip' },
		signal: controller.signal,
	});
	const reader = response.body!.getReader();
	let text = '';
	while (!text.includes('\n\n')) text += new TextDecoder().decode((await reader.read()).value);
	controller.abort();
	expect(text).toMatch(/^retry: 1000\ndata: \{"v":"[\da-f]{8}","at":\d+\}\n\n/);
});

test("the edge cache keeps an app's own __markless_version query apart from the deployed version", async () => {
	const answers = async (path: string) =>
		((await (await fetch(origin + path)).json()) as { answers: number }).answers;
	const first = await answers('/api/counted?__markless_version=one');
	expect(await answers('/api/counted?__markless_version=one')).toBe(first);
	expect(await answers('/api/counted?__markless_version=two')).toBeGreaterThan(first);
});
