import {
	cp,
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Page, type Request } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import {
	MARKLESS_BYTE_ATTRIBUTION,
	type ByteAttribution,
} from '../../../bundler/src/build/byte-attribution.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';
import { urlKeyedCache } from '../support/url-keyed-cache.ts';
import { PAGE_VALUES_HEADER, PAGE_VALUES_PATH_PREFIX, pageValuesPath } from '../../../web/src/fns/page-values-protocol.ts';
import { valuesAddress } from '../../src/vite/runtime/asked-values.ts';
import { IN_PLACE_LOCATION_HEADER } from '../../../web/src/fns/in-place-headers.ts';

// server/ reads the vendor key; pages/index.tsui reaches it only through lib/quotes.ts's import.meta.env.SSR half.
// Each cases/ page reaches a server env read at top level, as an author might by mistake, or code that may ship.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const SERVER_IN_BROWSER_ERROR = 'MARKLESS_SERVER_IN_BROWSER';
const BUILD_KEY = 'build-machine-vendor-key-41c2';
const RUN_KEY = 'run-time-vendor-key-88e0';
const DOTENV_KEY = 'dotenv-vendor-key-7d3f';

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];

async function app(...extraPages: string[]): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-server-boundary-')));
	roots.push(root);
	const fixture = resolve(import.meta.dirname, '../fixtures/server-boundary-app');
	await cp(fixture, root, {
		recursive: true,
		filter: (source) => !source.startsWith(join(fixture, 'cases')),
	});
	for (const extraPage of extraPages) {
		await mkdir(dirname(join(root, 'pages', extraPage)), { recursive: true });
		await cp(
			join(fixture, 'cases', `${extraPage}.tsui`),
			join(root, 'pages', `${extraPage}.tsui`),
		);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	for (const name of ['fake-pool', 'fake-host']) {
		await writeFile(
			join(root, 'vendor', name, 'package.json'),
			JSON.stringify({ name, type: 'module', exports: './index.js' }),
		);
		await symlink(join(root, 'vendor', name), join(root, 'node_modules', name), 'dir');
	}
	return root;
}

// Vite applies tsconfig paths only to files the tsconfig includes, and a folder entry covers no .tsui file.
async function withAliasSetup(root: string): Promise<void> {
	await writeFile(
		join(root, 'package.json'),
		JSON.stringify({
			name: 'server-boundary-app',
			private: true,
			imports: { '#server/*': './server/*' },
		}),
	);
	await writeFile(
		join(root, 'tsconfig.json'),
		JSON.stringify({
			compilerOptions: { paths: { '@/*': ['./*'] } },
			include: ['**/*.ts', '**/*.tsui'],
			exclude: ['node_modules', '.output'],
		}),
	);
}

async function buildError(root: string, resolveOptions?: Record<string, unknown>): Promise<string> {
	vi.stubEnv('VENDOR_API_KEY', BUILD_KEY);
	try {
		await buildFixture({ root, ...(resolveOptions && { resolve: resolveOptions }) });
	} catch (error) {
		return (error as Error).message;
	} finally {
		vi.unstubAllEnvs();
	}
	throw new Error(`the build of ${root} finished; it should have stopped`);
}

// The error's lines without the arrows that draw an import chain.
const errorLines = (message: string) =>
	message.split('\n').map((line) => line.replace(/^\s*(?:→ (?:import\(\) )?)?/, ''));

// Each named module appears in the error on its own line, in the order the import chain reaches it.
function expectChain(message: string, modules: readonly string[]): void {
	const lines = errorLines(message);
	const at = modules.map((module) => lines.findIndex((line) => line === module));
	expect(at, message).not.toContain(-1);
	expect(at, message).toEqual(at.toSorted((a, b) => a - b));
}

async function filesUnder(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name));
}

afterAll(async () => {
	await (await devServer)?.close();
	await (await counterServed)?.close();
	await (await reloadServed)?.close();
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

// A server asked to stop waits a second for its connections, so closing one here ends its process outright.
async function serveBuilt(root: string) {
	const { origin, close } = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1', VENDOR_API_KEY: RUN_KEY },
	});
	return { origin, close: () => close('SIGKILL') };
}

// The refusal has one section per module that reads a server env value, so each page here reaches a module of its own.
let refusedBuild: Promise<string> | undefined;
const browserReadRefusal = () =>
	(refusedBuild ??= app(
		'server-import',
		'server-pool-import',
		'vite-aliased-server-import',
		'aliased-server-import',
		'subpath-server-import',
		'env-read',
		'plain-export-server',
		'server-read-shared-helper',
		'server-read-address-and-state',
		'child-read-picked-literal',
		'child-read-picked-state',
	).then(async (root) => {
		await withAliasSetup(root);
		return buildError(root, { alias: { '~': root }, tsconfigPaths: true });
	}));

let nodeExportBuild: Promise<string> | undefined;
const nodeExportRefusal = () =>
	(nodeExportBuild ??= app('plain-export-node').then((root) => buildError(root)));
let openedBranchesBuild: Promise<string> | undefined;
const openedBranchesRefusal = () =>
	(openedBranchesBuild ??= app('server-read-opened-branches').then((root) => buildError(root)));

// Built before the tests' clocks start, as each waits for a slot; in turn, as each sets the key in process.env.
beforeAll(async () => {
	for (const build of [
		browserReadRefusal,
		nodeExportRefusal,
		openedBranchesRefusal,
		counterApp,
		reloadApp,
	])
		await build().catch(() => {});
}, 600_000);

// What that error says about one page: its import chain, the code that runs it, and the value it reads.
async function refusalOf(page: string): Promise<string> {
	const message = await browserReadRefusal();
	expect(message).toContain(SERVER_IN_BROWSER_ERROR);
	const sections = message.split('\n\n').filter((section) => errorLines(section).includes(`pages/${page}.tsui`));
	expect(sections, message).toHaveLength(1);
	return sections[0]!;
}

describe('server-only code and server env values stay out of the browser', () => {
	test('a page that imports a server/ module at top level stops the build with the import chain', async () => {
		expectChain(await refusalOf('server-import'), ['pages/server-import.tsui', 'server/vendors.ts']);
	});

	test('a package reached through a server/ module stops the build at the server/ module', async () => {
		expectChain(await refusalOf('server-pool-import'), ['pages/server-pool-import.tsui', 'server/pool.ts']);
	});

	test('a server/ module that needs no Node and reads no env value builds into the browser like any module', async () => {
		expect(await shippedModules(await counterApp())).toContain('server/rates.ts');
	});

	test.each([
		['a Vite resolve.alias', 'vite-aliased-server-import', 'server/by-vite-alias.ts'],
		['tsconfig paths read by resolve.tsconfigPaths', 'aliased-server-import', 'server/by-tsconfig-path.ts'],
		['a package.json imports entry', 'subpath-server-import', 'server/by-package-import.ts'],
	])('a page that imports a server/ module through %s stops the build', async (_, page, module) => {
		expectChain(await refusalOf(page), [`pages/${page}.tsui`, module]);
	});

	test('page code that reads a server env value stops the build and names the value', async () => {
		const refusal = await refusalOf('env-read');
		expect(refusal).toContain('VENDOR_API_KEY');
		expectChain(refusal, ['pages/env-read.tsui']);
		expect(await browserReadRefusal()).not.toContain(BUILD_KEY);
	});

	test('a plain export of a .tsui file that reaches a server/ module stops the build and names the export', async () => {
		const refusal = await refusalOf('plain-export-server');
		expectChain(refusal, ['pages/plain-export-server.tsui', 'server/by-plain-export.ts']);
		expect(refusal).toContain('its plain export `totalFor` imports the next module');
		expect(await browserReadRefusal()).toContain('Fix for `totalFor`');
	});

	test('a plain export of a .tsui file that reaches a Node built-in stops the build and names the export', async () => {
		const message = await nodeExportRefusal();
		expect(message).toContain('MARKLESS_NODE_IN_BROWSER');
		expect(message).toContain('node:fs');
		expect(message).toContain('its plain export `readNotes` imports it');
		expect(message).toContain('Fix for `readNotes`');
	});

	test('a plain export that reaches server/ only through the import.meta.env.SSR split builds', async () => {
		const root = await counterApp();
		for (const bytes of await publicJs(root)) expect(bytes).not.toContain(BUILD_KEY);
		expect(await counterHtml('/plain-export-split')).toContain('Split quotes');
	});

	test('the import.meta.env.SSR split keeps server/ and the key out of the browser and reads the key at run time', async () => {
		const root = await counterApp();
		const publicDir = join(root, '.output/public');
		const shipped = await shippedModules(root);
		expect(shipped).toContain('lib/quotes.ts');
		expect(shipped.filter((key) => key.startsWith('server/'))).toEqual(COUNTER_SERVER_MODULES);
		for (const file of await filesUnder(publicDir)) {
			const bytes = await readFile(file, 'utf8');
			expect(bytes.includes(BUILD_KEY), file).toBe(false);
			expect(bytes.includes(DOTENV_KEY), file).toBe(false);
		}
		const html = await counterHtml('/');
		expect(html).toContain(`<p data-total="">${100 + RUN_KEY.length}</p>`);
		expect(html).not.toContain(RUN_KEY);
		const { origin } = await counterServer();
		expect(await (await fetch(`${origin}/api/quote?jobs=2`)).json()).toEqual({
			total: 200 + RUN_KEY.length,
		});
	});

	test('a page and its lib module reached through tsconfig paths and package.json imports build, and server/ stays out of the browser', async () => {
		const root = await counterApp();
		const shipped = await shippedModules(root);
		expect(shipped).toContain('lib/aliased-quotes.ts');
		expect(shipped.filter((key) => key.startsWith('server/'))).toEqual(COUNTER_SERVER_MODULES);
		expect(await counterHtml('/aliased-quotes')).toContain(`<p data-total="">${100 + RUN_KEY.length}</p>`);
	});
});

async function shippedModules(root: string): Promise<string[]> {
	const attribution = JSON.parse(
		await readFile(
			marklessBuildManifestPath(join(root, '.output/public'), MARKLESS_BYTE_ATTRIBUTION),
			'utf8',
		),
	) as ByteAttribution;
	return Object.values(attribution.chunks).flatMap((chunk) =>
		chunk.modules.map(([, key]) => key),
	);
}

async function buildWithKey(
	root: string,
	options: { readonly nitro?: Record<string, unknown>; readonly resolve?: Record<string, unknown> } = {},
): Promise<void> {
	vi.stubEnv('VENDOR_API_KEY', BUILD_KEY);
	try {
		await buildFixture({ root, ...options });
	} finally {
		vi.unstubAllEnvs();
	}
}

// Pages that load nothing again from the server; one build serves every test that opens or inspects them.
let counterBuild: Promise<string> | undefined;
// The one server/ module those pages may ship, which server-plain-import reads: it needs no Node and no env value.
const COUNTER_SERVER_MODULES = ['server/rates.ts'];
const counterApp = () =>
	(counterBuild ??= app(
		'server-plain-import',
		'plain-export-split',
		'aliased-quotes',
		'server-read-with-counter',
		'async-read-with-handler',
		'address-read-no-server',
		'server-read-into-state',
		'server-read-in-body',
		'server-side-effect-import',
	).then(async (root) => {
		await withAliasSetup(root);
		await buildWithKey(root, { resolve: { tsconfigPaths: true } });
		return root;
	}));
// Nothing those pages do stays on the server, so one server answers for them all.
let counterServed: ReturnType<typeof serveBuilt> | undefined;
const counterServer = () => (counterServed ??= counterApp().then(serveBuilt));
const counterHtml = async (path: string) => (await fetch(`${(await counterServer()).origin}${path}`)).text();

// One build serves every page that reloads from the page.
let reloadBuild: Promise<string> | undefined;
const reloadApp = () =>
	(reloadBuild ??= app(
		'server-read-before-shown',
		'split-read-no-handler',
		'split-read-counting-same-file',
		'server-read-with-save',
		'server-read-save-keeps-input',
		'split-read-saving-child',
		'split-read-saving-sibling',
		'split-read-in-child',
		'server-read-two-saves',
		'server-read-address-page',
		'server-read-address-search',
		'server-read-address-slow',
		'server-read-address-open',
		'server-read-address-child-saves',
		'items/[id]',
		'server-read-account',
		'server-read-sign-in',
		'server-read-steps',
		'server-read-branches',
		'server-read-cached',
		'child-read-literals',
		'child-read-address',
		'child-read-whole-url',
		'child-notes/[id]',
		'child-read-loaded',
		'child-read-behind-if',
		'child-read-beside-count',
		'child-read-shared',
		'server-read-streaming',
		'server-read-node-package',
	).then(async (root) => {
		await cp(
			resolve(import.meta.dirname, '../fixtures/server-boundary-app/cases/guard.ts'),
			join(root, 'middleware/guard.ts'),
		);
		// Headers a site sets so its CDN keeps the page; the page's values must stay out of that cache.
		const headers = { 'cache-control': 'public, s-maxage=600', 'cdn-cache-control': 'public, max-age=600' };
		await buildWithKey(root, {
			nitro: { routeRules: { '/server-read-with-save': { headers }, '/server-read-cached': { swr: 600 } } },
		});
		return root;
	}));

// One server answers for that build, except in tests of what a cache keeps: nothing empties the cache of a route rule.
let reloadServed: ReturnType<typeof serveBuilt> | undefined;
const serveReloadApp = async () => asNew(await (reloadServed ??= reloadApp().then(serveBuilt)));
const reloadHtml = async (path: string) => (await fetch(`${(await serveReloadApp()).origin}${path}`)).text();

const errorCode = (reported: string) => /MARKLESS_[A-Z_]+/.exec(reported)?.[0];

// One dev server serves every page a test opens in dev.
let devServer: Promise<FixtureDevServer> | undefined;
const devApp = () =>
	(devServer ??= app(
		'server-read-before-shown',
		'server-import',
		'server-read-with-counter',
		'server-read-with-save',
		'child-read-literals',
	).then((root) => startFixtureDev(root, { env: { VENDOR_API_KEY: RUN_KEY } })));

// A server several tests save to answers each of them as a new one would.
async function asNew<Server extends { readonly origin: string }>(server: Server): Promise<Server> {
	expect((await fetch(`${server.origin}/api/reset`, { method: 'POST' })).status).toBe(200);
	return server;
}

// The dev server's verdict on a page loaded in a browser: 'ok', or the first error code it reported.
async function devVerdict(page: string): Promise<string> {
	const server = await devApp();
	const printed = server.output().length;
	const browser = await launchBrowser(chromium);
	try {
		const tab = await browser.newPage();
		const errors: string[] = [];
		tab.on('pageerror', (error) => errors.push(error.message));
		tab.on('console', (message) => {
			if (message.type() === 'error') errors.push(message.text());
		});
		const response = await tab.goto(`${server.origin}/${page}`);
		await tab.waitForLoadState('networkidle');
		const code = errorCode([...errors, server.output().slice(printed)].join('\n'));
		if (code) return code;
		if (response?.status() !== 200) return `status ${response?.status()}`;
		return errors[0] ?? 'ok';
	} finally {
		await browser.close();
	}
}

describe('a server module a page reaches only before the page is shown stays out of the browser', () => {
	test('a computed with no input the browser can change reads a server module, the build succeeds and the module ships in no browser chunk', async () => {
		const root = await reloadApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual([]);
		expect(await reloadHtml('/server-read-before-shown')).toContain(
			`<p data-total="">${200 + RUN_KEY.length}</p>`,
		);
	});

	test('a server/ file that imports only a package needing Node is a server module', async () => {
		expect((await shippedModules(await reloadApp())).filter((key) => key.startsWith('server/'))).toEqual([]);
		expect(await reloadHtml('/server-read-node-package')).toContain('<p data-host="">from the host</p>');
	});

	test('a server read copied into state() builds and the module ships in no browser chunk', async () => {
		const root = await counterApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual(COUNTER_SERVER_MODULES);
		expect(await counterHtml('/server-read-into-state')).toContain(
			`<p data-size="">${RUN_KEY.length}</p>`,
		);
	});

	test('a server read in the component body builds and the module ships in no browser chunk', async () => {
		const root = await counterApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual(COUNTER_SERVER_MODULES);
		expect(await counterHtml('/server-read-in-body')).toContain(
			`<p data-size="">${RUN_KEY.length}</p>`,
		);
	});

	test('a bare side-effect import of a server module in a page builds and the module ships in no browser chunk', async () => {
		const root = await counterApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual(COUNTER_SERVER_MODULES);
	});

	test('the dev server and the production build give the same verdict on a page that reads a server module only before it is shown', async () => {
		// The production build of this page finishes, which is its 'ok'.
		expect(await reloadHtml('/server-read-before-shown')).toContain('data-total');
		expect(await devVerdict('server-read-before-shown')).toBe('ok');
	});

	test('a page with a server read before it is shown and a counter wakes: the value shows, the button counts, and the module ships in no browser chunk', async () => {
		const root = await counterApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual(COUNTER_SERVER_MODULES);
		const server = await counterServer();
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const errors: string[] = [];
			tab.on('pageerror', (error) => errors.push(error.message));
			await tab.goto(`${server.origin}/server-read-with-counter`);
			await expect.poll(() => tab.textContent('[data-size]')).toBe(String(RUN_KEY.length));
			await tab.click('button');
			await tab.click('button');
			await expect.poll(() => tab.textContent('[data-presses]')).toBe('2');
			expect(errors).toEqual([]);
		} finally {
			await browser.close();
		}
	});

	test('a #/ visit to a page the browser never draws loads that page from the server', async () => {
		const server = await counterServer();
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			await tab.goto(`${server.origin}/#/server-read-with-counter`);
			await tab.waitForURL(`${server.origin}/server-read-with-counter`);
			await expect.poll(() => tab.textContent('[data-size]')).toBe(String(RUN_KEY.length));
		} finally {
			await browser.close();
		}
	});

	test('in dev, a #/ visit to a page the browser never draws loads that page from the server', async () => {
		const server = await devApp();
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			await tab.goto(`${server.origin}/#/server-read-with-counter`);
			await tab.waitForURL(`${server.origin}/server-read-with-counter`);
			await expect.poll(() => tab.textContent('[data-size]')).toBe(String(RUN_KEY.length));
		} finally {
			await browser.close();
		}
	});

	test('a helper shared by a computed shown before the page and a handler stops the build and names the handler', async () => {
		const refusal = await refusalOf('server-read-shared-helper');
		expectChain(refusal, ['pages/server-read-shared-helper.tsui', 'server/key-size.ts']);
		expect(refusal).toContain('handler');
		expect(refusal).toContain('it runs in the browser when the `click` event fires');
	});
});

describe('browser-run code that reaches a server module', () => {
	test('the build names the code and what makes it run in the browser, also now that a no-input read reloads from the page', async () => {
		const refusal = await refusalOf('server-import');
		expect(refusal).toContain('the async computed "total"');
		expect(refusal).toContain('it runs again in the browser when `jobs` changes');
	});

	// Dev does not tree-shake, so it reports a server read only when the browser performs it; a page load that changes
	// no input never runs the computed, while the build refuses it from what the output keeps.
	test.fails('the dev server reports it when the page loads, as the build does', async () => {
		expect(await devVerdict('server-import')).toBe(errorCode(await browserReadRefusal()));
	});
});

describe('a page that renders a server read from another file', () => {
	test('a child whose server read one page breaks is refused by the first client build', async () => {
		const root = await app('child-read-literals', 'child-read-picked-state');
		await writeFile(
			join(root, 'vite.config.ts'),
			`import { appendFileSync } from 'node:fs';
import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
const countBuilds = {
	name: 'count-builds',
	applyToEnvironment: ({ config }) => config.consumer === 'client',
	buildStart: () => appendFileSync(import.meta.dirname + '/client-builds', '.'),
};
export default { plugins: [markless(), router(), countBuilds] };
`,
		);
		await expect(buildFixture({ root, configFile: join(root, 'vite.config.ts') })).rejects.toThrow();
		expect(await readFile(join(root, 'client-builds'), 'utf8')).toBe('.');
	});

	test('a page that renders a child file with a server read and has no handler anywhere builds and ships no server module', async () => {
		const root = await reloadApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual([]);
		expect(await reloadHtml('/split-read-no-handler')).toContain(
			`<p data-total="">asked 1 with a ${RUN_KEY.length} character key</p>`,
		);
	});
});

async function publicJs(root: string): Promise<string[]> {
	const files = (await filesUnder(join(root, '.output/public'))).filter((file) => file.endsWith('.js'));
	return Promise.all(files.map((file) => readFile(file, 'utf8')));
}

// A built page in Chromium, with the server's env key, the same-origin requests it sends after load, and its page errors.
async function openReloadApp(
	page: string,
	{
		server: opened,
		inFront,
		until = 'networkidle',
	}: {
		/** Answers for the page instead of the shared server, and stops when the page closes. */
		readonly server?: Awaited<ReturnType<typeof serveBuilt>>;
		readonly inFront?: typeof urlKeyedCache;
		/** `commit` hands the page over while the server still streams it, with every request of that load recorded. */
		readonly until?: 'networkidle' | 'commit';
	} = {},
) {
	const server = opened ?? (await serveReloadApp());
	const cache = await inFront?.(server.origin);
	const { origin } = cache ?? server;
	const browser = await launchBrowser(chromium);
	const tab = await browser.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(error.message));
	// `path` is the page's own address, `address` the one on the wire.
	const requests: { method: string; path: string; address: string; values: string | undefined }[] = [];
	tab.on('request', (request) => {
		if (!['fetch', 'xhr', 'document'].includes(request.resourceType())) return;
		const url = new URL(request.url());
		if (url.origin !== origin) return;
		const asked = request.headers()[PAGE_VALUES_HEADER] === undefined ? undefined : valuesAddress(url);
		const { pathname, search } = asked?.page ?? url;
		requests.push({
			method: request.method(),
			path: pathname + search,
			address: url.pathname + url.search,
			values: asked?.names,
		});
	});
	if (until === 'commit') await tab.goto(`${origin}/${page}`, { waitUntil: until });
	else {
		await tab.goto(`${origin}/${page}`);
		await tab.waitForLoadState(until);
		requests.length = 0;
	}
	return {
		origin,
		tab,
		errors,
		requests,
		async close() {
			await browser.close();
			await cache?.close();
			await opened?.close();
		},
	};
}

// Asks a page for its values by hand, as the page's own code does.
function askValues(page: string, graphNodeIds: readonly string[], cookie = ''): Promise<Response> {
	const url = new URL(page);
	url.pathname = pageValuesPath(graphNodeIds, url.pathname);
	return fetch(url, {
		headers: { [PAGE_VALUES_HEADER]: '1', cookie },
		redirect: 'manual',
	});
}

// After a handler saves, a no-input async value that reads a server module asks the page's own address for its new answer.
describe('after a save, a server read reloads from the page, never running in the browser', () => {

	test('an async server read on a page with a counter builds, and neither the server module nor the read ships to the browser', async () => {
		const root = await reloadApp();
		const shipped = await shippedModules(root);
		expect(shipped.filter((key) => key.startsWith('server/'))).toEqual([]);
		for (const bytes of await publicJs(root)) expect(bytes).not.toContain('quoteTotal');
		const page = await openReloadApp('split-read-counting-same-file');
		try {
			await expect.poll(() => page.tab.textContent('[data-total]')).toBe(String(200 + RUN_KEY.length));
			await page.tab.click('[data-count]');
			await page.tab.click('[data-count]');
			await expect.poll(() => page.tab.textContent('[data-presses]')).toBe('2');
			expect(page.requests).toEqual([]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a save shows the new row, with exactly the save and one values-only GET of the page address', async () => {
		const root = await reloadApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual([]);
		const page = await openReloadApp('server-read-with-save');
		try {
			await expect.poll(() => page.tab.textContent('[data-count]')).toBe('0');
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-count]')).toBe('1');
			await expect.poll(() => page.tab.textContent('[data-rows] li')).toBe(`row 1 (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			expect(page.requests.map(({ method, path, values }) => [method, path, values !== undefined])).toEqual([
				['POST', '/api/rows', false],
				['GET', '/server-read-with-save', true],
			]);
			expect(page.requests[1]!.address).toBe('/_markless/values/computed~3Arows/server-read-with-save');
			expect(page.errors).toEqual([]);
			const asked = await askValues(`${page.origin}/server-read-with-save`, ['computed:rows', 'computed:not-shown']);
			expect(asked.headers.get('cache-control')).toBe('no-store');
			expect(asked.headers.get('cdn-cache-control')).toBeNull();
			expect(asked.headers.get('vary')).toContain(PAGE_VALUES_HEADER);
			expect(asked.headers.get('content-type')).toContain('application/json');
			const { values } = (await asked.json()) as { values: { graphNodeId: string }[] };
			expect(values.map((value) => value.graphNodeId)).toEqual(['computed:rows']);
			const malformed = await fetch(`${page.origin}/_markless/values/~E0~A4~A/server-read-with-save`, {
				headers: { [PAGE_VALUES_HEADER]: '1' },
			});
			expect(malformed.status).toBe(400);
		} finally {
			await page.close();
		}
	});

	test('in dev, a save shows the new row through the page\'s own address', async () => {
		const server = await asNew(await devApp());
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const errors: string[] = [];
			tab.on('pageerror', (error) => errors.push(error.message));
			const asked: string[] = [];
			tab.on('request', (request) => {
				if (request.headers()[PAGE_VALUES_HEADER] !== undefined) asked.push(valuesAddress(new URL(request.url()))!.page.pathname);
			});
			await tab.goto(`${server.origin}/server-read-with-save`);
			await expect.poll(() => tab.textContent('[data-count]')).toBe('0');
			await tab.waitForLoadState('networkidle');
			// The first press loads the page's code module by module, which alone can outlast a poll.
			const answered = tab.waitForResponse((response) => valuesAddress(new URL(response.url())) !== undefined);
			await tab.click('[data-save]');
			expect((await answered).status()).toBe(200);
			await expect.poll(() => tab.textContent('[data-count]')).toBe('1');
			expect(asked).toEqual(['/server-read-with-save']);
			expect(errors).toEqual([]);
		} finally {
			await browser.close();
		}
	});

	test('typed text, an open details element, the scroll position and the same DOM nodes survive the reload', async () => {
		const page = await openReloadApp('server-read-save-keeps-input');
		try {
			await expect.poll(() => page.tab.textContent('[data-count]')).toBe('0');
			await page.tab.fill('[data-note]', 'kept words');
			await page.tab.click('[data-more] summary');
			await page.tab.evaluate(() => {
				const held = globalThis as unknown as { heldNodes: Element[] };
				held.heldNodes = ['[data-note]', '[data-more]', '[data-count]', '[data-save]'].map(
					(selector) => document.querySelector(selector)!,
				);
			});
			await page.tab.evaluate(() => window.scrollTo(0, 700));
			await page.tab.locator('[data-save]').dispatchEvent('click');
			await expect.poll(() => page.tab.textContent('[data-count]')).toBe('1');
			expect(await page.tab.inputValue('[data-note]')).toBe('kept words');
			expect(await page.tab.evaluate(() => (document.querySelector('[data-more]') as HTMLDetailsElement).open)).toBe(true);
			expect(await page.tab.evaluate(() => window.scrollY)).toBe(700);
			expect(
				await page.tab.evaluate(() =>
					(globalThis as unknown as { heldNodes: Element[] }).heldNodes.every(
						(node, at) =>
							node.isConnected &&
							node === document.querySelector(['[data-note]', '[data-more]', '[data-count]', '[data-save]'][at]!),
					),
				),
			).toBe(true);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test.each([
		['a child in another file holds the saving handler', 'split-read-saving-child'],
		['a sibling in another file holds the saving handler', 'split-read-saving-sibling'],
		['the page holds the saving handler and a child file reads', 'split-read-in-child'],
	])('%s: the page builds and a save shows the server\'s new answer', async (_, name) => {
		const root = await reloadApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual([]);
		for (const bytes of await publicJs(root)) expect(bytes).not.toContain('askedTimes');
		const page = await openReloadApp(name);
		try {
			await expect.poll(() => page.tab.textContent('[data-total]')).toBe(`asked 1 with a ${RUN_KEY.length} character key`);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-total]')).toBe(`asked 2 with a ${RUN_KEY.length} character key`);
			await expect.poll(() => page.tab.textContent('[data-status]')).toBe('saved');
			expect(page.requests.filter((request) => request.values !== undefined)).toHaveLength(1);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a second save during the reload: only the final answer shows, and the answer asked before it never does', async () => {
		const page = await openReloadApp('server-read-two-saves');
		try {
			await expect.poll(() => page.tab.textContent('[data-count]')).toBe(`0 rows (${RUN_KEY.length})`);
			await page.tab.evaluate(() => {
				const shown = ((globalThis as unknown as { shown: string[] }).shown = [] as string[]);
				const target = document.querySelector('main')!;
				new MutationObserver(() => {
					const text = document.querySelector('[data-count]')?.textContent;
					if (text && text !== shown.at(-1)) shown.push(text);
				}).observe(target, { subtree: true, childList: true, characterData: true });
			});
			await page.tab.click('[data-save]');
			await expect.poll(() => page.requests.some((request) => request.values !== undefined)).toBe(true);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-count]'), { timeout: 10_000 }).toBe(`2 rows (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			expect(await page.tab.evaluate(() => (globalThis as unknown as { shown: string[] }).shown)).not.toContain(
				`1 rows (${RUN_KEY.length})`,
			);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	const cookie = (page: { readonly origin: string; readonly tab: Page }, name: string, value: string) =>
		page.tab.context().addCookies([{ name, value, url: page.origin }]);

	// Every different text the page's own value shows from this call on, starting with the one shown now.
	const recordAccount = (tab: Page) =>
		tab.evaluate(() => {
			const shown = ((globalThis as unknown as { shownAccounts: string[] }).shownAccounts = [] as string[]);
			const record = () => {
				const text = document.querySelector('[data-account]')?.textContent;
				if (text && !shown.includes(text)) shown.push(text);
			};
			record();
			new MutationObserver(record).observe(document, { subtree: true, childList: true, characterData: true });
		});
	const shownAccounts = (tab: Page) =>
		tab.evaluate(() => (globalThis as unknown as { shownAccounts?: string[] }).shownAccounts);
	const account = (visit: number) => `account ${visit} (${RUN_KEY.length})`;
	const signInShown = `sign-in (${RUN_KEY.length})`;

	test('a link pressed while a save is being read again wins over the redirect that read answers', async () => {
		const page = await openReloadApp('server-read-account');
		try {
			await expect.poll(() => page.tab.textContent('[data-account]')).toBe(account(1));
			// Wake the navigation code first, so the press is the router's.
			await page.tab.evaluate(() => {
				const link = document.body.appendChild(document.createElement('a'));
				link.href = '/server-read-sign-in';
				link.focus();
				link.remove();
			});
			await page.tab.waitForFunction(() => '__marklessFragmentNav' in document);
			const gate = () => {
				let open = () => {};
				const opened = new Promise<void>((resolve) => (open = resolve));
				return { open, opened };
			};
			const values = gate(), next = gate();
			await page.tab.route(/\/_markless\/values\//, async (route) => (await values.opened, route.continue()));
			let answered = false;
			page.tab.on('response', (response) => (answered ||= response.url().includes('/_markless/values/')));
			await page.tab.route(/\/_markless\/fragment\/server-read-address-search/, async (route) => {
				await next.opened;
				await route.continue().catch(() => {});
			});
			await cookie(page, 'signed-out', 'guard');
			await page.tab.click('[data-save]');
			await expect.poll(() => page.requests.filter(({ values }) => values !== undefined).length).toBe(1);
			await page.tab.evaluate(() => {
				const link = document.body.appendChild(document.createElement('a'));
				link.href = '/server-read-address-search?q=a';
				link.click();
			});
			values.open();
			await expect.poll(() => answered).toBe(true);
			await page.tab.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
			next.open();
			await expect.poll(() => page.tab.locator('[data-filter]').count()).toBe(1);
			expect(new URL(page.tab.url()).pathname).toBe('/server-read-address-search');
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	// The entry a press writes says a page is on its way; a reload, or Forward to it after Back, finds it with none.
	test.each([
		['the tab is reloaded', async (tab: Page) => void (await tab.reload())],
		[
			'Back cancels it and Forward returns to its entry',
			async (tab: Page) => {
				const entry = () => tab.evaluate(() => (history.state as { __marklessFragment?: { waiting?: object } } | null)?.__marklessFragment?.waiting);
				await tab.evaluate(() => history.back());
				await expect.poll(entry).toBeUndefined();
				await tab.evaluate(() => (addEventListener('popstate', () => document.body.setAttribute('data-moved', ''), { once: true }), history.forward()));
				await tab.waitForSelector('[data-moved]');
				await expect.poll(entry).toBeUndefined();
			},
		],
	])('a redirect answered to a save is followed after a link was pressed and %s', async (_, drop) => {
		const page = await openReloadApp('server-read-account');
		try {
			await page.tab.route(/\/_markless\/fragment\/server-read-address-search/, () => {});
			await page.tab.evaluate(() => {
				const link = document.body.appendChild(document.createElement('a'));
				link.href = '/server-read-address-search?q=a';
				link.click();
			});
			await drop(page.tab);
			await cookie(page, 'signed-out', 'guard');
			await page.tab.click('[data-save]');
			await expect.poll(() => new URL(page.tab.url()).pathname).toBe('/server-read-sign-in');
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test.each([
		['the page itself', 'page', '/server-read-sign-in?from=account'],
		['middleware', 'guard', '/server-read-sign-in?from=guard'],
	])('a save after the session ended, redirected by %s: the visitor lands on the target in place, and its value never shows on the page that asked', async (_, by, target) => {
		const page = await openReloadApp('server-read-account');
		try {
			await expect.poll(() => page.tab.textContent('[data-account]')).toBe(account(1));
			await recordAccount(page.tab);
			await cookie(page, 'signed-out', by);
			const entries = await page.tab.evaluate(() => history.length);
			// The page left is fetched once more for Back. The server counts that visit too, so it must be over before the next test starts the count anew.
			const fetchedForBack = page.tab.waitForResponse((response) => new URL(response.url()).pathname === '/_markless/fragment/server-read-account');
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-sign-in]')).toBe(signInShown);
			const landed = new URL(page.tab.url());
			expect(landed.pathname + landed.search).toBe(target);
			// The same document still runs: its record survived, and holds nothing the target answered.
			expect(await shownAccounts(page.tab)).toEqual([account(1)]);
			expect(await page.tab.evaluate(() => history.length)).toBe(entries);
			expect(page.requests.filter(({ values }) => values !== undefined).map(({ path }) => path)).toEqual([
				'/server-read-account',
			]);
			await fetchedForBack;
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a redirect no code of the app answered, such as a proxy in front of it, loads the page address as a document', async () => {
		const page = await openReloadApp('server-read-account');
		try {
			await expect.poll(() => page.tab.textContent('[data-account]')).toBe(account(1));
			await page.tab.route('**/server-read-account', (route) =>
				route.fulfill({ status: 302, headers: { location: '/server-read-sign-in?from=proxy' } }),
			);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-sign-in]')).toBe(signInShown);
			expect(new URL(page.tab.url()).search).toBe('?from=proxy');
			expect(page.requests.map(({ path, values }) => [path, values !== undefined])).toEqual([
				['/api/save', false],
				['/server-read-account', true],
				['/server-read-account', false],
				['/server-read-sign-in?from=proxy', false],
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a redirect to another query of a page updated in place: the page stays, takes that address and shows its value', async () => {
		const page = await openReloadApp('server-read-steps');
		try {
			await expect.poll(() => page.tab.textContent('[data-account]')).toBe(account(1));
			await page.tab.fill('[data-note]', 'kept words');
			await cookie(page, 'step-done', '1');
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-step]')).toBe('2');
			await expect.poll(() => page.tab.textContent('[data-account]')).toBe(account(2));
			expect(new URL(page.tab.url()).search).toBe('?step=2');
			expect(await page.tab.inputValue('[data-note]')).toBe('kept words');
			expect(page.requests.filter(({ values }) => values !== undefined).map(({ path }) => path)).toEqual([
				'/server-read-steps',
				'/server-read-steps?step=2',
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a 401, 403, 404 or 500 answer, or a cached document, fails the value in its @catch and never shows what was answered', async () => {
		const page = await openReloadApp('server-read-account');
		try {
			await expect.poll(() => page.tab.textContent('[data-account]')).toBe(account(1));
			await recordAccount(page.tab);
			for (const status of [401, 403, 404, 500]) {
				await cookie(page, 'answer', String(status));
				await page.tab.click('[data-save]');
				await expect.poll(() => page.tab.textContent('[data-failed]')).toContain(`answered ${status} `);
			}
			await page.tab.context().clearCookies();
			await page.tab.route('**/server-read-account', (route) =>
				route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><p data-account>cached</p>' }),
			);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-failed]')).toContain('answered 200 text/html');
			expect(await shownAccounts(page.tab)).toEqual([account(1)]);
			expect(new URL(page.tab.url()).pathname).toBe('/server-read-account');
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a save answered while Back is on its way to another page: the page still shown asks its own address, not the one Back named', async () => {
		const page = await openReloadApp('server-read-steps');
		try {
			await expect.poll(() => page.tab.textContent('[data-account]')).toBe(account(1));
			await page.tab.evaluate(() => {
				const link = document.body.appendChild(document.createElement('a'));
				link.href = '/server-read-account';
				link.click();
			});
			await expect.poll(() => new URL(page.tab.url()).pathname).toBe('/server-read-account');
			await expect.poll(() => page.tab.textContent('[data-account]')).toContain('account');
			// A reload forgets the page Back names, so its fetch is on the way while the save is answered.
			await page.tab.reload();
			await page.tab.waitForLoadState('networkidle');
			// Back is the router's once its code runs, which a focus on any page link starts.
			await page.tab.evaluate(() => {
				const link = document.body.appendChild(document.createElement('a'));
				link.href = '/server-read-sign-in';
				link.focus();
				link.remove();
			});
			await page.tab.waitForFunction(() => '__marklessFragmentNav' in document);
			let release = () => {};
			const held = new Promise<void>((resolve) => (release = resolve));
			await page.tab.route('**/_markless/fragment/server-read-steps', async (route) => {
				await held;
				await route.continue();
			});
			page.requests.length = 0;
			await page.tab.evaluate(() => history.back());
			await expect.poll(() => new URL(page.tab.url()).pathname).toBe('/server-read-steps');
			await page.tab.locator('[data-save]').dispatchEvent('click');
			await expect
				.poll(() => page.requests.filter(({ values }) => values !== undefined).map(({ path }) => path))
				.toEqual(['/server-read-account']);
			release();
			await expect.poll(() => page.tab.textContent('[data-step]')).toBe('1');
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a values request to a page that redirects gets the location and the cookies of that redirect, and none of the values', async () => {
		const server = await serveReloadApp();
		const ask = (path: string, cookies = '') => askValues(server.origin + path, ['computed:page'], cookies);
		for (const by of ['page', 'guard']) {
			const redirected = await ask('/server-read-account', `signed-out=${by}`);
			expect(redirected.status).toBe(200);
			expect(redirected.headers.get('location')).toBeNull();
			expect(redirected.headers.get(IN_PLACE_LOCATION_HEADER)).toContain('/server-read-sign-in?from=');
			expect(redirected.headers.get('cache-control')).toBe('no-store');
			expect(redirected.headers.get('vary')).toContain(PAGE_VALUES_HEADER);
			expect(await redirected.text()).toBe('');
		}
		// The page sets a public Cache-Control and a Vary of its own; neither may let a shared cache keep the values.
		const values = await ask('/server-read-account');
		expect(values.headers.get('cache-control')).toBe('no-store');
		expect(values.headers.get('vary')).toContain(PAGE_VALUES_HEADER);
		const loaded = await fetch(`${server.origin}/server-read-account`, {
			headers: { cookie: 'signed-out=page' },
			redirect: 'manual',
		});
		expect(loaded.status).toBe(302);
		expect(loaded.headers.get('location')).toBe('/server-read-sign-in?from=account');
	});

	test('pages with an async value, a handler or an address input, and no server import ship none of the page reload code', async () => {
		const root = await counterApp();
		const shipped = await shippedModules(root);
		expect(shipped.some((key) => key.startsWith('web/fns/'))).toBe(true);
		expect(shipped.filter((key) => key.includes('page-values') || key.includes('ask-page'))).toEqual([]);
	});
});

// A server read whose only inputs are the page address (its query or path params) asks that address, never running in the browser.
describe('a server read that follows the page address asks the page, never running in the browser', () => {
	const asked = (requests: { method: string; path: string; values: string | undefined }[]) =>
		requests.map(({ method, path, values }) => [method, path, values !== undefined]);

	test('a list keyed on ?page= follows next and previous with one values request each, and the server module ships in no browser chunk', async () => {
		const root = await reloadApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual([]);
		for (const bytes of await publicJs(root)) {
			expect(bytes).not.toContain('listPage');
			expect(bytes).not.toContain('findItem');
		}
		const page = await openReloadApp('server-read-address-page?page=1');
		try {
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})b (${RUN_KEY.length})`);
			await page.tab.hover('[data-next]');
			await page.tab.click('[data-next]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`c (${RUN_KEY.length})d (${RUN_KEY.length})`);
			expect(page.tab.url()).toBe(`${page.origin}/server-read-address-page?page=2`);
			await page.tab.click('[data-prev]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})b (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page.requests)).toEqual([
				['GET', '/server-read-address-page?page=2', true],
				['GET', '/server-read-address-page?page=1', true],
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	// The value's key holds a URLSearchParams, which the page's payload cannot carry.
	test('a read taking url.searchParams.get() directly is served, and an in-place query change asks for it once', async () => {
		const page = await openReloadApp('server-read-address-open?open=a');
		try {
			const served = await fetch(`${page.origin}/server-read-address-open?open=a`);
			expect(served.status).toBe(200);
			expect(await served.text()).toContain(`a (${RUN_KEY.length})`);
			expect(await page.tab.textContent('[data-entry]')).toBe(`a (${RUN_KEY.length})`);
			await page.tab.evaluate(() => ((window as { stayed?: boolean }).stayed = true));
			await page.tab.click('[data-open]');
			await expect.poll(() => page.tab.textContent('[data-entry]')).toBe(`b (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			expect(await page.tab.evaluate(() => (window as { stayed?: boolean }).stayed)).toBe(true);
			expect(asked(page.requests)).toEqual([['GET', '/server-read-address-open?open=b', true]]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('back and forward ask the page for the address they show', async () => {
		const page = await openReloadApp('server-read-address-page?page=1');
		try {
			await expect.poll(() => page.tab.textContent('[data-page]')).toBe('1');
			await page.tab.click('[data-next]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`c (${RUN_KEY.length})d (${RUN_KEY.length})`);
			await page.tab.goBack();
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})b (${RUN_KEY.length})`);
			await page.tab.goForward();
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`c (${RUN_KEY.length})d (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page.requests)).toEqual([
				['GET', '/server-read-address-page?page=2', true],
				['GET', '/server-read-address-page?page=1', true],
				['GET', '/server-read-address-page?page=2', true],
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a handler that changes the filter in the address shows the filtered rows from one values request', async () => {
		const page = await openReloadApp('server-read-address-search?q=a');
		try {
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})`);
			await page.tab.click('[data-filter]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`e (${RUN_KEY.length})`);
			expect(page.tab.url()).toBe(`${page.origin}/server-read-address-search?q=e`);
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page.requests)).toEqual([['GET', '/server-read-address-search?q=e', true]]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('an address that now redirects to another page: the visitor lands there, and Back returns to the address before it', async () => {
		const page = await openReloadApp('server-read-address-page?page=1');
		try {
			await expect.poll(() => page.tab.textContent('[data-page]')).toBe('1');
			await page.tab.context().addCookies([{ name: 'signed-out', value: 'guard', url: page.origin }]);
			const entries = await page.tab.evaluate(() => history.length);
			await page.tab.click('[data-next]');
			await expect.poll(() => page.tab.textContent('[data-sign-in]')).toBe(`sign-in (${RUN_KEY.length})`);
			expect(page.tab.url()).toBe(`${page.origin}/server-read-sign-in?from=page-2`);
			expect(await page.tab.evaluate(() => history.length)).toBe(entries + 1);
			expect(asked(page.requests).filter(([, , values]) => values)).toEqual([
				['GET', '/server-read-address-page?page=2', true],
			]);
			await page.tab.goBack();
			await expect.poll(() => page.tab.textContent('[data-page]')).toBe('1');
			expect(page.tab.url()).toBe(`${page.origin}/server-read-address-page?page=1`);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('an address that now redirects to another query of the page: the page stays and shows the rows of that query', async () => {
		const page = await openReloadApp('server-read-address-page?page=3');
		try {
			await expect.poll(() => page.tab.textContent('[data-page]')).toBe('3');
			await page.tab.context().addCookies([{ name: 'one-page', value: '1', url: page.origin }]);
			await page.tab.click('[data-prev]');
			await expect.poll(() => page.tab.textContent('[data-page]')).toBe('1');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})b (${RUN_KEY.length})`);
			expect(page.tab.url()).toBe(`${page.origin}/server-read-address-page?page=1`);
			expect(asked(page.requests).every(([method, , values]) => method === 'GET' && values)).toBe(true);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a save and then a page change: each asks its address once and no stale rows show', async () => {
		const page = await openReloadApp('server-read-address-page?page=1');
		try {
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})b (${RUN_KEY.length})`);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`new6 (${RUN_KEY.length})a (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			await page.tab.click('[data-next]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`b (${RUN_KEY.length})c (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			// A write drops the linked page fetched ahead, so the router may fetch it again; the page itself is never fetched.
			expect(asked(page.requests.filter((request) => !request.path.startsWith('/_markless/fragment/server-read-address-search')))).toEqual([
				['POST', '/api/page-rows', false],
				['GET', '/server-read-address-page?page=1', true],
				['GET', '/server-read-address-page?page=2', true],
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('two address changes in quick succession: only the last answer shows', async () => {
		const page = await openReloadApp('server-read-address-slow?page=1');
		try {
			await expect.poll(() => page.tab.textContent('[data-shown]')).toBe(`page 1 (${RUN_KEY.length})`);
			await page.tab.evaluate(() => {
				const shown = ((globalThis as unknown as { shown: string[] }).shown = [] as string[]);
				new MutationObserver(() => {
					const text = document.querySelector('[data-shown]')?.textContent;
					if (text && text !== shown.at(-1)) shown.push(text);
				}).observe(document.querySelector('main')!, { subtree: true, childList: true, characterData: true });
			});
			// The first request is over once its answer arrived or the page gave it up.
			const firstOver = new Promise<void>((done) => {
				const over = (request: Request) => void (new URL(request.url()).search === '?page=2' && done());
				page.tab.on('requestfinished', over);
				page.tab.on('requestfailed', over);
			});
			await page.tab.click('[data-two]');
			await expect.poll(() => page.requests.length).toBe(1);
			await page.tab.click('[data-three]');
			await expect.poll(() => page.tab.textContent('[data-shown]'), { timeout: 10_000 }).toBe(`page 3 (${RUN_KEY.length})`);
			await firstOver;
			await page.tab.evaluate(() => new Promise((painted) => requestAnimationFrame(() => setTimeout(painted))));
			expect(await page.tab.textContent('[data-shown]')).toBe(`page 3 (${RUN_KEY.length})`);
			expect(await page.tab.evaluate(() => (globalThis as unknown as { shown: string[] }).shown)).not.toContain(
				`page 2 (${RUN_KEY.length})`,
			);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a path param page: a save asks its own path, and a link to another id brings the value with the page, asked once', async () => {
		const page = await openReloadApp('items/1');
		try {
			await expect.poll(() => page.tab.textContent('[data-item]')).toBe(`item 1 seen 1 (${RUN_KEY.length})`);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-item]')).toBe(`item 1 seen 2 (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			await page.tab.click('[data-item-two]');
			await expect.poll(() => page.tab.textContent('[data-item]')).toMatch(/^item 2 /);
			await page.tab.waitForLoadState('networkidle');
			// The navigation brings /items/2 with its value: it is never asked for again. /items/1 is fetched for Back.
			expect(asked(page.requests.filter((request) => !/^\/_markless\/fragment\/items\/[12]$/.test(request.path)))).toEqual([
				['POST', '/api/page-rows', false],
				['GET', '/items/1', true],
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a save from a plain handler in a child file asks the page address once', async () => {
		const page = await openReloadApp('server-read-address-child-saves?page=1');
		try {
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})b (${RUN_KEY.length})`);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`new6 (${RUN_KEY.length})a (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page.requests)).toEqual([
				['POST', '/api/page-rows', false],
				['GET', '/server-read-address-child-saves?page=1', true],
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a values answer is never fetched ahead and never answers a navigation', async () => {
		const page = await openReloadApp('server-read-address-page?page=1');
		try {
			await expect.poll(() => page.tab.textContent('[data-page]')).toBe('1');
			await page.tab.click('[data-next]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`c (${RUN_KEY.length})d (${RUN_KEY.length})`);
			await page.tab.click('[data-other]');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`a (${RUN_KEY.length})`);
			await page.tab.goBack();
			await expect.poll(() => page.tab.textContent('[data-page]')).toBe('2');
			await expect.poll(() => page.tab.textContent('[data-rows]')).toBe(`c (${RUN_KEY.length})d (${RUN_KEY.length})`);
			await page.tab.waitForLoadState('networkidle');
			const values = page.requests.filter((request) => request.values !== undefined);
			expect(values.map((request) => request.path)).toEqual(['/server-read-address-page?page=2']);
			const navigations = page.requests.filter((request) => request.path.startsWith('/_markless/fragment/'));
			expect(navigations.length).toBeGreaterThan(0);
			expect(navigations.filter((request) => request.values !== undefined)).toEqual([]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('an input from the address next to a plain state() input stays refused, naming the state', async () => {
		const message = await refusalOf('server-read-address-and-state');
		expectChain(message, ['pages/server-read-address-and-state.tsui', 'server/pages.ts']);
		expect(message).toContain('the async computed "rows"');
		expect(message).toContain('it runs again in the browser when `size` changes');
	});


});

// The server answers a value only where a load of the page renders the @try that shows it.
describe('a server read inside a branch', () => {
	test('a read shown only in a branch the browser opens stops the build: in the page, in a child, and in a child only the branch renders', async () => {
		const message = await openedBranchesRefusal();
		expect(message).toContain('MARKLESS_SERVER_READ_IN_BROWSER_BRANCH');
		for (const [read, branch] of [
			['total', '@if (open)'],
			['inPanel', '@if (shown)'],
			['inTab', '@switch (tab)'],
		])
			expect(message).toMatch(new RegExp(`"${read}"[^]*?${branch!.replace(/[()]/g, '\\$&')}`));
	});

	const openBranches = async () => {
		const page = await openReloadApp('server-read-branches');
		let saved = 0;
		return {
			...page,
			shows: (name: string, rows: number) =>
				expect.poll(() => page.tab.textContent(`[data-${name}]`)).toBe(`${name}: ${rows} saved`),
			hides: (...names: string[]) =>
				expect.poll(() => page.tab.locator(names.map((name) => `[data-${name}]`).join()).count()).toBe(0),
			toggle: (name: string) => page.tab.click(`[data-toggle-${name}]`),
			async save() {
				await page.tab.click('[data-save]');
				await expect.poll(() => page.tab.textContent('[data-saved]')).toBe(String(++saved));
				await page.tab.waitForLoadState('networkidle');
			},
		};
	};

	test('a branch that starts open and a @try around the branch show the answer of a save made while they are open', async () => {
		const page = await openBranches();
		try {
			await page.shows('starts', 0);
			await page.hides('around', 'secret');
			await page.toggle('around');
			await page.shows('around', 0);
			await page.save();
			await page.shows('starts', 1);
			await page.shows('around', 1);
			await page.toggle('starts');
			await page.toggle('around');
			await page.hides('starts', 'around');
			await page.save();
			await page.toggle('starts');
			await page.toggle('around');
			await page.save();
			await page.shows('starts', 3);
			await page.shows('around', 3);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a branch closed during a save shows that save\'s answer when it opens again', async () => {
		const page = await openBranches();
		try {
			await page.toggle('starts');
			await page.hides('starts');
			await page.save();
			await page.toggle('starts');
			await page.shows('starts', 1);
		} finally {
			await page.close();
		}
	});

	test('a value behind a branch the server decides is neither answered nor run for a visitor the page does not show it to', async () => {
		const server = await serveReloadApp();
		const ask = async (cookie: string) =>
			(await askValues(`${server.origin}/server-read-branches`, ['computed:secret'], cookie)).text();
		for (const cookie of ['', 'role=guest']) {
			const answer = await ask(cookie);
			expect(answer).toContain('"values":[]');
			expect(answer).not.toContain('secret: run');
		}
		expect(await ask('role=admin')).toContain('secret: run 1');
	});
});

// Every caller of these children passes a constant, the page address or a loaded value, so the server can render the same value.
describe('a server read in a child whose props the server knows asks the page', () => {
	const size = RUN_KEY.length;
	const notes = (tab: Page, inside = '') => tab.locator(`${inside} [data-note]`).allTextContents();
	const asked = (page: Awaited<ReturnType<typeof openBuilt>>) =>
		page.requests.filter(({ values }) => values !== undefined).map(({ path }) => path);

	test('literals, the same at every call site or different: a save shows the new answer of each, and no server code ships', async () => {
		const root = await reloadApp();
		expect((await shippedModules(root)).filter((key) => key.startsWith('server/'))).toEqual([]);
		for (const bytes of await publicJs(root)) {
			expect(bytes).not.toContain('savedNote');
			expect(bytes).not.toContain('stageTotal');
		}
		const page = await openReloadApp('child-read-literals');
		try {
			await expect.poll(() => notes(page.tab)).toEqual([`left: 0 saved (${size})`, `right: 0 saved (${size})`]);
			await page.tab.click('[data-save]');
			await expect.poll(() => notes(page.tab)).toEqual([`left: 1 saved (${size})`, `right: 1 saved (${size})`]);
			await expect.poll(() => page.tab.textContent('[data-stage]')).toBe(`won: 1 saved (${size})`);
			// The first save loads each component's code as it is needed; from then on one request answers them together.
			await page.tab.waitForLoadState('networkidle');
			expect(new Set(asked(page))).toEqual(new Set(['/child-read-literals']));
			page.requests.length = 0;
			await page.tab.click('[data-save]');
			await expect.poll(() => notes(page.tab)).toEqual([`left: 2 saved (${size})`, `right: 2 saved (${size})`]);
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page)).toEqual(['/child-read-literals']);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('the address handed down one level and two: an address change and a save each show the answer for the address shown', async () => {
		const page = await openReloadApp('child-read-address?tab=a');
		const shown = (tab: string, saved: number) => [
			`${tab}: ${saved} saved (${size})`,
			`section-${tab}: ${saved} saved (${size})`,
		];
		try {
			await expect.poll(() => notes(page.tab)).toEqual(shown('a', 0));
			await page.tab.click('[data-next]');
			await expect.poll(() => notes(page.tab)).toEqual(shown('b', 0));
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page)).toEqual(['/child-read-address?tab=b']);
			await page.tab.click('[data-save]');
			await expect.poll(() => notes(page.tab)).toEqual(shown('b', 1));
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page)).toEqual(['/child-read-address?tab=b', '/child-read-address?tab=b']);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('the whole url handed to a child: a link brings the value with the page, and a save asks the new address', async () => {
		const page = await openReloadApp('child-read-whole-url?tab=a');
		const shown = (saved: number) => [`b: ${saved} saved (${size})`, `section-b: ${saved} saved (${size})`];
		try {
			await page.tab.click('[data-next]');
			await expect.poll(() => notes(page.tab)).toEqual(shown(0));
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page)).toEqual([]);
			await page.tab.click('[data-save]');
			await expect.poll(() => notes(page.tab)).toEqual(shown(1));
			await page.tab.waitForLoadState('networkidle');
			expect(asked(page)).toEqual(['/child-read-whole-url?tab=b']);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a path param handed to a child: a save asks its own path', async () => {
		const page = await openReloadApp('child-notes/7');
		try {
			await expect.poll(() => notes(page.tab)).toEqual([`7: 0 saved (${size})`]);
			await page.tab.click('[data-save]');
			await expect.poll(() => notes(page.tab)).toEqual([`7: 1 saved (${size})`]);
			expect(asked(page)).toEqual(['/child-notes/7']);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a field of a loaded value and the rows of a loaded list: a save that changes both shows each child its new answer', async () => {
		const page = await openReloadApp('child-read-loaded');
		try {
			await expect.poll(() => notes(page.tab, '[data-newest]')).toEqual([`newest0: 0 saved (${size})`]);
			await expect.poll(() => notes(page.tab, '[data-rows]')).toEqual([`t1: 0 saved (${size})`]);
			await page.tab.click('[data-save]');
			await expect.poll(() => notes(page.tab, '[data-newest]')).toEqual([`newest1: 1 saved (${size})`]);
			await expect.poll(() => notes(page.tab, '[data-rows]')).toEqual([`t2: 1 saved (${size})`, `t1: 1 saved (${size})`]);
			await page.tab.waitForLoadState('networkidle');
			expect(new Set(asked(page))).toEqual(new Set(['/child-read-loaded']));
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a component inside one an @if shows reads server code: the app builds and a save shows its new answer', async () => {
		const page = await openReloadApp('child-read-behind-if');
		try {
			await expect.poll(() => notes(page.tab)).toEqual([`first: 0 saved (${size})`]);
			await page.tab.click('[data-save]');
			await expect.poll(() => notes(page.tab)).toEqual([`first: 1 saved (${size})`]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a shared() read a child shows: a branch of the page that opens shows it without asking, and a save changes both', async () => {
		const page = await openReloadApp('child-read-shared');
		const shown = () => page.tab.locator('[data-summary], [data-details]').allTextContents();
		try {
			await page.tab.click('[data-open]');
			await expect.poll(shown).toEqual(['total: 0 saved', 'total: 0 saved']);
			expect(page.requests).toEqual([]);
			await page.tab.click('[data-save]');
			await expect.poll(shown).toEqual(['total: 1 saved', 'total: 1 saved']);
			expect(page.requests.map(({ method, path }) => [method, path])).toEqual([
				['POST', '/api/rows'],
				['GET', '/child-read-shared'],
			]);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a value and a child read that waits for it: one request brings both, so no frame shows the new one beside the old', async () => {
		const page = await openReloadApp('child-read-beside-count');
		try {
			await expect.poll(() => notes(page.tab)).toEqual([`t1: 0 saved (${size})`]);
			// Long enough that a value from a second request would be on screen beside the first one's.
			await page.tab.route(`**${PAGE_VALUES_PATH_PREFIX}/**`, async (route) => {
				await new Promise((resolve) => setTimeout(resolve, 200));
				await route.continue();
			});
			await page.tab.evaluate(() => {
				const shown = ((window as unknown as { shown: string[] }).shown = []) as string[];
				const frame = () => {
					const now = `${document.querySelector('[data-count]')?.textContent} | ${document.querySelector('[data-note]')?.textContent}`;
					if (shown.at(-1) !== now) shown.push(now);
					requestAnimationFrame(frame);
				};
				frame();
			});
			await page.tab.click('[data-save]');
			const frames = () => page.tab.evaluate(() => (window as unknown as { shown: string[] }).shown);
			// The page changes before the frame that shows it, so the last frame is awaited, not the text.
			await expect.poll(async () => (await frames()).at(-1)).toBe(`1 | t2: 1 saved (${size})`);
			await page.tab.waitForLoadState('networkidle');
			expect(await frames()).toEqual([`0 | t1: 0 saved (${size})`, `1 | t2: 1 saved (${size})`]);
			expect(asked(page)).toEqual(['/child-read-beside-count']);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('a child behind a branch the server decides: a request made by hand gets no value the page does not show that visitor', async () => {
		const server = await serveReloadApp();
		const page = `${server.origin}/child-read-literals`;
		const names = async (cookie: string) => {
			const html = await (await fetch(page, { headers: { cookie } })).text();
			return [...new Set(html.match(/[\w:-]*computed:note\b/g))];
		};
		const admin = await names('role=admin');
		expect(admin).toHaveLength(3);
		expect(await (await askValues(page, admin, 'role=admin')).text()).toContain('secret: 0 saved');
		const guest = await (await askValues(page, admin, 'role=guest')).text();
		expect(guest).toContain('left: 0 saved');
		expect(guest).not.toContain('secret');
	});

	test('in dev, a save shows the new answer of the child on the page', async () => {
		const server = await asNew(await devApp());
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const errors: string[] = [];
			tab.on('pageerror', (error) => errors.push(error.message));
			await tab.goto(`${server.origin}/child-read-literals`);
			await tab.waitForLoadState('networkidle');
			expect(await notes(tab)).toEqual([`left: 0 saved (${size})`, `right: 0 saved (${size})`]);
			// The first save compiles the code that asks, so the answer has no useful time limit of its own.
			const answered = tab.waitForResponse((response) => response.request().headers()[PAGE_VALUES_HEADER] !== undefined);
			await tab.click('[data-save]');
			await answered;
			await expect.poll(() => notes(tab)).toEqual([`left: 1 saved (${size})`, `right: 1 saved (${size})`]);
			expect(errors).toEqual([]);
		} finally {
			await browser.close();
		}
	});

	test('a child two pages render, one of them with state: refused, naming that page, the prop and what to do instead', async () => {
		const message = await browserReadRefusal();
		expect(message).toContain('server/picked.ts');
		expect(message).toContain('the async computed "picked"');
		expect(message).toContain('it runs again in the browser when `name` changes');
		expect(message).toMatch(/<PickedState> in \S*pages\/child-read-picked-state\.tsui passes it `chosen`/);
		expect(message).not.toContain('<PickedLiteral>');
		expect(message).toContain('put it in the page address');
		expect(message).toContain('find it in data the page already loaded');
	});
});

describe('a cache that keeps answers by address alone never mixes a page with its values', () => {
	test.each([
		['a shared cache in front of the server', 'server-read-with-save', '[data-count]', ['0', '1', '2'], urlKeyedCache],
		['a route rule that caches the page', 'server-read-cached', '[data-rows]', ['rows: 0 saved', 'rows: 1 saved', 'rows: 2 saved'], undefined],
	] as const)('%s: each save shows its answer, and the address still loads as the page', async (_, path, shown, answers, inFront) => {
		const page = await openReloadApp(path, { server: await serveBuilt(await reloadApp()), inFront });
		try {
			await expect.poll(() => page.tab.textContent(shown)).toBe(answers[0]);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent(shown)).toBe(answers[1]);
			await page.tab.click('[data-save]');
			await expect.poll(() => page.tab.textContent(shown)).toBe(answers[2]);
			const loaded = await fetch(`${page.origin}/${path}`);
			expect(loaded.headers.get('content-type')).toContain('text/html');
			expect(await loaded.text()).toContain('data-save');
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});

	test('values asked for before the page was ever loaded are not kept as the page', async () => {
		const server = await serveBuilt(await reloadApp());
		const cache = await urlKeyedCache(server.origin);
		try {
			for (const page of [`${cache.origin}/server-read-with-save`, `${server.origin}/server-read-cached`]) {
				const values = await askValues(page, ['computed:rows']);
				expect(values.headers.get('content-type')).toContain('application/json');
				expect((await fetch(page)).headers.get('content-type')).toContain('text/html');
			}
		} finally {
			await cache.close();
			await server.close();
		}
	});

	test('a visit to a values address, typed or shared, lands on the page it names, and never on another site', async () => {
		const page = await openReloadApp('server-read-with-save', {
			server: await serveBuilt(await reloadApp()),
			inFront: urlKeyedCache,
		});
		try {
			for (const path of ['/server-read-with-save', '/server-read-cached?from=mail']) {
				const [pathname, search = ''] = path.split('?');
				await page.tab.goto(page.origin + pageValuesPath(['computed:rows'], pathname!) + (search && `?${search}`));
				expect(page.tab.url()).toBe(page.origin + path);
				await expect.poll(() => page.tab.locator('[data-save]').count()).toBe(1);
				expect((await fetch(page.origin + path, { redirect: 'manual' })).status).toBe(200);
			}
			const visit = await fetch(`${page.origin}/_markless/values/computed~3Arows//other.example/x`, { redirect: 'manual' });
			expect([visit.status, visit.headers.get('location'), visit.headers.get('cache-control')]).toEqual([
				303,
				'/other.example/x',
				'no-store',
			]);
			// The header on a page address answers the page, so no cache can hold values under it.
			const answer = await fetch(`${page.origin}/server-read-cached?header`, {
				headers: { [PAGE_VALUES_HEADER]: 'computed%3Arows' },
			});
			expect(answer.headers.get('content-type')).toContain('text/html');
			expect(await answer.text()).toContain('data-save');
		} finally {
			await page.close();
		}
	});
});

describe('a server read still streaming when the page wakes', () => {
	test('values on their way with the page are not asked for again, one or two to a @try, and a save made before they arrive still shows its answer', async () => {
		const page = await openReloadApp('server-read-streaming', { until: 'commit' });
		try {
			await expect.poll(() => page.tab.textContent('[data-seen]')).toBe('seen');
			expect(await page.tab.locator('[data-pair-loading]').count()).toBe(1);
			await page.tab.waitForSelector('[data-pair]');
			await page.tab.waitForSelector('[data-alone]');
			await page.tab.waitForLoadState('networkidle');
			expect(await page.tab.textContent('[data-alone]')).toBe('alone: run 1, 0 saved');
			expect(await page.tab.textContent('[data-pair]')).toBe('left: run 1, 0 saved and right: run 1, 0 saved');
			expect(page.requests.filter(({ values }) => values !== undefined)).toEqual([]);

			// The next load is woken and saves before its values arrive.
			await page.tab.goto(`${page.origin}/server-read-streaming`, { waitUntil: 'commit' });
			await expect.poll(() => page.tab.textContent('[data-seen]')).toBe('seen');
			expect(await page.tab.locator('[data-pair-loading]').count()).toBe(1);
			await page.tab.click('[data-save]');
			await page.tab.waitForFunction(() => document.querySelector('[data-saved]')?.textContent === '1');
			await page.tab.waitForLoadState('networkidle');
			await expect.poll(() => page.tab.textContent('[data-alone]')).toContain('1 saved');
			await expect.poll(() => page.tab.textContent('[data-pair]')).toMatch(/left: run \d, 1 saved and right: run \d, 1 saved/);
			expect(page.errors).toEqual([]);
		} finally {
			await page.close();
		}
	});
});

// Last, because the refusals it makes the shared dev server print would count against a page opened after it.
test('the dev server serves pages and endpoints but no env file text', async () => {
	const server = await devApp();
	expect((await fetch(`${server.origin}/`)).status).toBe(200);
	expect(await (await fetch(`${server.origin}/api/quote?jobs=2`)).json()).toMatchObject({
		total: expect.any(Number),
	});
	for (const path of ['/.env', '/.env?raw', '/.env?url', '/.env?import']) {
		const response = await fetch(`${server.origin}${path}`);
		const body = await response.text();
		expect(response.ok, path).toBe(false);
		expect(body, path).toContain(SERVER_IN_BROWSER_ERROR);
		expect(body, path).not.toContain(DOTENV_KEY);
	}
});
