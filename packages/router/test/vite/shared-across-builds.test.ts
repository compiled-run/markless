import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'pathe';
import {
	chromium,
	firefox,
	webkit,
	type Browser,
	type BrowserType,
	type Page,
} from '@playwright/test';
import { importMapScript, marklessImportMapPath } from '@markless/bundler/rolldown';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Apps built separately, each on its own, share one shared() definition on one document (spec 03, micro-frontend state).

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const fixtures = resolve(import.meta.dirname, '../fixtures/across-apps');
let scratch = '';
const servers: BuiltServer[] = [];
const hosts: Server[] = [];
const browsers: Browser[] = [];

type ImportMap = { readonly imports: Record<string, string> };
type App = {
	readonly origin: string;
	readonly publicDir: string;
	readonly importMap: ImportMap;
};
const apps: Record<string, App> = {};

async function link(from: string, to: string) {
	await mkdir(resolve(to, '..'), { recursive: true });
	await symlink(from, to, 'dir');
}

async function buildApp(name: string, fixture: string, statePackage = 'state') {
	const root = join(scratch, name);
	await cp(join(fixtures, fixture), root, { recursive: true });
	for (const pkg of ['core', 'router'])
		await link(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg));
	await link(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'));
	await link(join(scratch, statePackage), join(root, 'node_modules/@acme/state'));
	await buildFixture({ root });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	servers.push(server);
	const publicDir = join(root, '.output/public');
	apps[name] = {
		origin: server.origin,
		publicDir,
		importMap: JSON.parse(await readFile(marklessImportMapPath(publicDir), 'utf8')) as ImportMap,
	};
}

type Served = { head: string; bodyAttributes: string; body: string };

// What a host does with an app's page: drop the app's own import map, keep its head, and move its body into an element.
async function served(name: string): Promise<Served> {
	const app = apps[name]!;
	const html = (await (await fetch(`${app.origin}/`)).text()).replace(
		importMapScript(app.importMap),
		'',
	);
	const headAt = html.indexOf('<head>') + '<head>'.length;
	const bodyAt = html.indexOf('<body');
	const bodyOpenEnd = html.indexOf('>', bodyAt);
	return {
		head: html.slice(headAt, html.indexOf('</head>')),
		bodyAttributes: html.slice(bodyAt + '<body'.length, bodyOpenEnd),
		body: html.slice(bodyOpenEnd + 1, html.lastIndexOf('</body>')),
	};
}

const container = (page: Served) => `<div${page.bodyAttributes}>${page.body}</div>`;

// The host's one import map is the plain union of every app's entries.
const unionImportMap = (names: readonly string[]): ImportMap => ({
	imports: Object.assign({}, ...names.map((name) => apps[name]!.importMap.imports)),
});

type Host = { readonly apps: readonly string[]; readonly later?: readonly string[] };

const HOSTS = {
	cart: { apps: ['shop', 'widget'], later: ['badge'] },
	shell: { apps: ['header', 'sidebar'] },
	mismatch: { apps: ['shop', 'widgetV2'] },
} satisfies Record<string, Host>;

// Every app is built with the default base, so all their files sit side by side under one origin; built file names are content hashes.
async function file(host: Host, path: string): Promise<Buffer | undefined> {
	for (const name of [...host.apps, ...(host.later ?? [])]) {
		const bytes = await readFile(join(apps[name]!.publicDir, path)).catch(() => undefined);
		if (bytes) return bytes;
	}
	return undefined;
}

async function startHost(host: Host) {
	const server = createServer(async (request, response) => {
		const url = new URL(request.url ?? '/', 'http://host');
		if (url.pathname === '/') {
			const pages = await Promise.all(host.apps.map(served));
			const map = unionImportMap([...host.apps, ...(host.later ?? [])]);
			response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
			response.end(
				[
					'<!doctype html><html lang="en"><head><meta charset="utf-8">',
					importMapScript(map),
					...pages.map((page) => page.head),
					'</head><body>',
					...pages.map(container),
					'<div id="later"></div></body></html>',
				].join(''),
			);
			return;
		}
		if (url.pathname.startsWith('/later/')) {
			response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
			response.end(container(await served(url.pathname.slice('/later/'.length))));
			return;
		}
		const bytes = await file(host, url.pathname);
		response.writeHead(bytes ? 200 : 404, {
			'content-type': extname(url.pathname) === '.js' ? 'text/javascript' : 'application/octet-stream',
		});
		response.end(bytes);
	});
	hosts.push(server);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

const hostOrigins: Partial<Record<keyof typeof HOSTS, string>> = {};

beforeAll(async () => {
	scratch = await mkdtemp(join(tmpdir(), 'markless-across-builds-'));
	for (const pkg of ['state', 'state-v2']) {
		await cp(join(fixtures, pkg), join(scratch, pkg), { recursive: true });
		await link(join(packagesRoot, 'core'), join(scratch, pkg, 'node_modules/@markless/core'));
	}
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await Promise.all([
			buildApp('shop', 'shop'),
			buildApp('widget', 'widget'),
			buildApp('badge', 'badge'),
			buildApp('widgetV2', 'widget', 'state-v2'),
			buildApp('header', 'header'),
			buildApp('sidebar', 'sidebar'),
		]);
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	for (const [name, host] of Object.entries(HOSTS))
		hostOrigins[name as keyof typeof HOSTS] = await startHost(host);
}, 300_000);

afterAll(async () => {
	await Promise.all(browsers.map((browser) => browser.close()));
	for (const host of hosts) host.close();
	await Promise.all(servers.map((server) => server.close()));
	if (scratch) await rm(scratch, { recursive: true, force: true });
});

const counts = (page: Page) =>
	page.evaluate(() =>
		Object.fromEntries(
			[...document.querySelectorAll('[data-app]')].map((app) => [
				app.getAttribute('data-app'),
				(app.matches('[data-count]') ? app : app.querySelector('[data-count]'))?.textContent,
			]),
		),
	);

const sidebar = (page: Page) =>
	page.evaluate(() => ({
		open: document.querySelector('[data-open-cart]')?.textContent ?? null,
		toggle: document.querySelector('[data-app="header"] [data-toggle]')?.textContent?.trim(),
	}));

const launched = new Map<BrowserType, Promise<Browser>>();
async function open(type: BrowserType, host: keyof typeof HOSTS) {
	let browser = launched.get(type);
	if (!browser) {
		browser = launchBrowser(type);
		launched.set(type, browser);
		browsers.push(await browser);
	}
	const page = await (await browser).newPage();
	const problems: string[] = [];
	page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
	// Firefox prints a logged Error as "Error"; its message is read from the argument.
	page.on('console', async (message) => {
		if (message.type() !== 'error') return;
		const args = await Promise.all(
			message
				.args()
				.map((arg) => arg.evaluate((value) => (value instanceof Error ? value.message : String(value)))),
		).catch(() => [message.text()]);
		problems.push(`console: ${args.join(' ') || message.text()}`);
	});
	page.on(
		'response',
		(response) => response.status() >= 400 && problems.push(`${response.status()}: ${response.url()}`),
	);
	await page.goto(hostOrigins[host]!);
	return { page, problems };
}

async function mountLater(page: Page, name: string) {
	await page.evaluate(async (url) => {
		const html = await (await fetch(url)).text();
		const slot = document.getElementById('later')!;
		slot.append(document.createRange().createContextualFragment(html));
	}, `/later/${name}`);
}

// CI's unit job installs Chromium and WebKit; Firefox runs where it is installed.
const browserTypes = [
	['chromium', chromium],
	['webkit', webkit],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
] as const;

test('no two builds give one import-map name or one file path to different files', async () => {
	const builds = Object.entries(apps).filter(([name]) => name !== 'widgetV2');
	const named = new Map<string, string>();
	const clashes: string[] = [];
	for (const [name, app] of builds)
		for (const [specifier, url] of Object.entries(app.importMap.imports)) {
			const other = named.get(specifier);
			if (other !== undefined && other !== url) clashes.push(`${name}: ${specifier}`);
			named.set(specifier, url);
		}
	const files = new Map<string, Buffer>();
	for (const [name, app] of builds)
		for (const path of await readdir(app.publicDir, { recursive: true })) {
			const bytes = await readFile(join(app.publicDir, path)).catch(() => undefined);
			if (!bytes) continue;
			const other = files.get(path);
			if (other && !other.equals(bytes)) clashes.push(`${name}: ${path}`);
			files.set(path, bytes);
		}
	expect(clashes).toEqual([]);
});

for (const [label, type] of browserTypes) {
	test(`${label}: a write in either app shows in both, both ways, through the definition's own function`, async () => {
		const { page, problems } = await open(type, 'cart');
		expect(await counts(page)).toEqual({ shop: '0', widget: '0' });
		await page.click('[data-app="shop"] [data-add]');
		await expect.poll(() => counts(page)).toEqual({ shop: '1', widget: '1' });
		await page.click('[data-app="widget"] [data-one]');
		await expect.poll(() => counts(page)).toEqual({ shop: '2', widget: '2' });
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => counts(page)).toEqual({ shop: '7', widget: '7' });
		await page.click('[data-app="shop"] [data-set]');
		await expect.poll(() => counts(page)).toEqual({ shop: '10', widget: '10' });
		expect(problems).toEqual([]);
		await page.close();
	});

	test(`${label}: an app mounted after a write starts from the live value, and a reload starts every app again`, async () => {
		const { page, problems } = await open(type, 'cart');
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => counts(page)).toEqual({ shop: '5', widget: '5' });
		await mountLater(page, 'widget');
		await page.click('#later [data-app="widget"] [data-one]');
		await expect.poll(() => page.locator('[data-app="widget"] [data-count]').allTextContents()).toEqual([
			'6',
			'6',
		]);
		await expect.poll(() => counts(page)).toEqual({ shop: '6', widget: '6' });
		await page.reload();
		expect(await counts(page)).toEqual({ shop: '0', widget: '0' });
		await page.click('[data-app="shop"] [data-add]');
		await expect.poll(() => counts(page)).toEqual({ shop: '1', widget: '1' });
		expect(problems).toEqual([]);
		await page.close();
	});

	test(`${label}: an app that has not started shows another app's write`, async () => {
		const { page, problems } = await open(type, 'cart');
		await mountLater(page, 'badge');
		await page.click('[data-app="shop"] [data-add]');
		await expect.poll(() => counts(page)).toEqual({ shop: '1', widget: '1', badge: '1' });
		expect(problems).toEqual([]);
		await page.close();
	});

	test(`${label}: an app built from another shape of the definition keeps its own and says so`, async () => {
		const { page, problems } = await open(type, 'mismatch');
		await page.click('[data-app="shop"] [data-add]');
		await expect.poll(() => counts(page)).toEqual({ shop: '1', widget: '0' });
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => counts(page)).toEqual({ shop: '1', widget: '5' });
		expect(
			problems.filter((problem) => problem.includes('MARKLESS_SHARED_SHAPE_MISMATCH')),
		).toHaveLength(1);
		await page.close();
	});

	test(`${label}: a header bundle opens the sidebar bundle built separately, and the sidebar closes it`, async () => {
		const { page, problems } = await open(type, 'shell');
		expect(await sidebar(page)).toEqual({ open: null, toggle: 'Show cart' });
		await page.click('[data-app="header"] [data-open]');
		await expect.poll(() => sidebar(page)).toEqual({ open: 'cart-7', toggle: 'Hide cart' });
		await page.click('[data-app="sidebar"] [data-toggle]');
		await expect.poll(() => sidebar(page)).toEqual({ open: null, toggle: 'Show cart' });
		await page.click('[data-app="header"] [data-toggle]');
		await expect.poll(() => sidebar(page)).toEqual({ open: 'cart-7', toggle: 'Hide cart' });
		expect(problems).toEqual([]);
		await page.close();
	});
}
