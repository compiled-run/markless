import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type BrowserType, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';
import type { MarklessRouterOptions } from '../../src/vite/index.ts';
import { FRAGMENT_PATH_PREFIX } from '../../src/vite/fragment-navigation.ts';
import { PAGE_PARTS_HEADER, type PageParts } from '../../src/vite/runtime/page-parts.ts';

// Separately built apps on one page share one shared() definition from a common package (spec 03, micro-frontend state).

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const fixtures = resolve(import.meta.dirname, '../fixtures/across-apps');
let scratch = '';
const servers: BuiltServer[] = [];
const hosts: Server[] = [];
const origins: Record<string, string> = {};
const serverOf: Record<string, BuiltServer> = {};
const browsers: Browser[] = [];

async function link(from: string, to: string) {
	await mkdir(resolve(to, '..'), { recursive: true });
	await symlink(from, to, 'dir');
}

async function buildApp(
	name: string,
	fixture: string,
	base: string,
	statePackage = 'state',
	apps?: Record<string, string>,
) {
	const root = join(scratch, name);
	await cp(join(fixtures, fixture), root, { recursive: true });
	for (const pkg of ['core', 'router'])
		await link(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg));
	await link(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'));
	await link(join(scratch, statePackage), join(root, 'node_modules/@acme/state'));
	await link(join(fixtures, 'app-call'), join(root, 'node_modules/@markless-internal/app'));
	// `apps` is internal: the author-facing option is a proposal the owner has not approved.
	await buildFixture({ root, base, ...(apps && { router: { apps } as MarklessRouterOptions }) });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	servers.push(server);
	serverOf[name] = server;
	origins[name] = server.origin;
}

type ImportMap = { readonly imports: Record<string, string> };
type Served = { head: string; bodyAttributes: string; body: string; importMap: ImportMap };

// Stands in for the page-joining helper, the one supported way to host several builds on a page: cuts each app's served page into the parts a joined document needs.
function cut(html: string): Served {
	const mapOpen = '<script type="importmap">';
	const mapAt = html.indexOf(mapOpen);
	const mapEnd = html.indexOf('</script>', mapAt);
	const bodyAt = html.indexOf('<body');
	const bodyOpenEnd = html.indexOf('>', bodyAt);
	return {
		importMap: JSON.parse(html.slice(mapAt + mapOpen.length, mapEnd)) as ImportMap,
		head: html.slice(mapEnd + '</script>'.length, html.indexOf('</head>')),
		bodyAttributes: html.slice(bodyAt + '<body'.length, bodyOpenEnd),
		body: html.slice(bodyOpenEnd + 1, html.lastIndexOf('</body>')),
	};
}

type Host = {
	readonly shell: string;
	readonly embedded: ReadonlyArray<{ readonly name: string; readonly base: string }>;
};

const HOSTS = {
	shop: {
		shell: 'shop',
		embedded: [
			{ name: 'widget', base: '/widget/' },
			{ name: 'badge', base: '/badge/' },
		],
	},
	mismatch: { shell: 'shop', embedded: [{ name: 'widgetV2', base: '/v2/' }] },
} satisfies Record<string, Host>;

// Each app's import map is scoped to its own base, so the names two builds share resolve to each build's own files.
function hostDocument(shell: Served, embedded: ReadonlyArray<{ served: Served; base: string }>) {
	const map = {
		imports: shell.importMap.imports,
		scopes: Object.fromEntries(embedded.map((app) => [app.base, app.served.importMap.imports])),
	};
	return [
		'<!doctype html><html lang="en"><head><meta charset="utf-8">',
		`<script type="importmap">${JSON.stringify(map)}</script>`,
		shell.head,
		...embedded.map((app) => app.served.head),
		`</head><body${shell.bodyAttributes}>${shell.body}`,
		...embedded.map((app) => `<div${app.served.bodyAttributes}>${app.served.body}</div>`),
		'</body></html>',
	].join('');
}

// Each app's server serves its files at its root; on the host they sit under the app's base.
function upstream(host: Host, url: string): Promise<Response> {
	const app = host.embedded.find((candidate) => url.startsWith(candidate.base));
	return app ? fetch(origins[app.name] + url.slice(app.base.length - 1)) : fetch(origins[host.shell] + url);
}

async function startHost(host: Host) {
	const served = async (name: string) => cut(await (await fetch(`${origins[name]}/`)).text());
	const server = createServer(async (request, response) => {
		const url = request.url ?? '/';
		if (url === '/') {
			const document = hostDocument(
				await served(host.shell),
				await Promise.all(host.embedded.map(async (app) => ({ served: await served(app.name), base: app.base }))),
			);
			response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
			response.end(document);
			return;
		}
		const answer = await upstream(host, url);
		response.writeHead(answer.status, {
			'content-type': answer.headers.get('content-type') ?? 'application/octet-stream',
		});
		response.end(Buffer.from(await answer.arrayBuffer()));
	});
	hosts.push(server);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

const hostOrigins: Partial<Record<keyof typeof HOSTS, string>> = {};

beforeAll(async () => {
	scratch = await mkdtemp(join(tmpdir(), 'markless-across-apps-'));
	for (const pkg of ['state', 'state-v2']) {
		await cp(join(fixtures, pkg), join(scratch, pkg), { recursive: true });
		await link(join(packagesRoot, 'core'), join(scratch, pkg, 'node_modules/@markless/core'));
	}
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await Promise.all([
			buildApp('widget', 'widget', '/widget/'),
			buildApp('badge', 'badge', '/badge/'),
			buildApp('widgetV2', 'widget', '/v2/', 'state-v2'),
		]);
		await buildApp('shop', 'shop', '/', 'state', {
			widget: `${origins.widget}/`,
			other: `${await startOtherVersion()}/`,
		});
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	for (const [name, host] of Object.entries(HOSTS))
		hostOrigins[name as keyof typeof HOSTS] = await startHost(host);
	joinedOrigin = await startRoutes([{ name: 'widget', base: '/widget/' }]);
}, 300_000);

// An app that answers for its page parts as a build of another Markless version would.
async function startOtherVersion() {
	const server = createServer((_request, response) => {
		response.writeHead(200, { 'content-type': 'application/json' });
		response.end(JSON.stringify({ version: '0.0.0-other', base: '/other/', importMap: { imports: {} }, head: '', html: '', data: [], run: [], locators: [] }));
	});
	hosts.push(server);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

// One origin that sends each app's files to its server by base, as a path-routed deployment does; the shop joins its own pages.
async function startRoutes(embedded: Host['embedded']) {
	const host: Host = { shell: 'shop', embedded };
	const server = createServer(async (request, response) => {
		const answer = await upstream(host, request.url ?? '/');
		response.writeHead(answer.status, {
			'content-type': answer.headers.get('content-type') ?? 'application/octet-stream',
		});
		response.end(Buffer.from(await answer.arrayBuffer()));
	});
	hosts.push(server);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

let joinedOrigin = '';

afterAll(async () => {
	await Promise.all(browsers.map((browser) => browser.close()));
	for (const host of hosts) host.close();
	await Promise.all(servers.map((server) => server.close()));
	if (scratch) await rm(scratch, { recursive: true, force: true });
});

const shown = (page: Page) =>
	page.evaluate(() =>
		Object.fromEntries(
			[...document.querySelectorAll('[data-app]')].map((app) => [
				app.getAttribute('data-app'),
				(app.matches('[data-count]') ? app : app.querySelector(':scope > [data-count]'))?.textContent,
			]),
		),
	);

const launched = new Map<BrowserType, Promise<Browser>>();
async function open(type: BrowserType, host: keyof typeof HOSTS | `/${string}`) {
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
			message.args().map((arg) => arg.evaluate((value) => (value instanceof Error ? value.message : String(value)))),
		).catch(() => [message.text()]);
		problems.push(`console: ${args.join(' ') || message.text()}`);
	});
	page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()}: ${response.url()}`));
	await page.goto(host.startsWith('/') ? joinedOrigin + host : hostOrigins[host as keyof typeof HOSTS]!);
	return { page, problems };
}

test('an app serves its page as the parts another page joins: import map, head, markup, payload and version', async () => {
	const answer = await fetch(`${origins.widget}/`, { method: 'POST', headers: { [PAGE_PARTS_HEADER]: '1' } });
	expect(answer.headers.get('content-type')).toContain('application/json');
	const parts = (await answer.json()) as PageParts;
	const served = cut(await (await fetch(`${origins.widget}/`)).text());
	const { version } = JSON.parse(readFileSync(join(packagesRoot, 'router/package.json'), 'utf8')) as { version: string };
	expect(parts.version).toBe(version);
	expect(parts.base).toBe('/widget/');
	expect(parts.importMap).toEqual(served.importMap);
	expect(served.head).toContain(parts.head);
	expect(parts.html).toMatch(/^<aside data-app="widget">.*<\/aside><script type="@markless\/core\/route">/);
	expect(parts.data.map((script) => /^<script type="([^"]+)"/.exec(script)?.[1])).toEqual(['markless/state', 'markless/view']);
	expect(parts.run).toHaveLength(1);
	for (const script of [...parts.data, ...parts.run]) expect(served.body).toContain(script);
	expect(parts.html).not.toContain('data-markless-router-link-resumer');
	const get = await fetch(`${origins.widget}/`, { headers: { [PAGE_PARTS_HEADER]: '1' } });
	expect(get.headers.get('content-type')).toContain('text/html');
});

test('a page that shows an app built with another Markless version is refused before it is shown, naming both', async () => {
	const answer = await fetch(`${origins.shop}/other`);
	expect(answer.status).toBe(500);
	expect(await answer.text()).not.toContain('data-app="shop"');
	const { version } = JSON.parse(readFileSync(join(packagesRoot, 'router/package.json'), 'utf8')) as { version: string };
	expect(await serverOf.shop!.waitForOutput('MARKLESS_APP_VERSION_MISMATCH')).toContain(
		`was built with Markless 0.0.0-other, and this app with Markless ${version}`,
	);
});

test('a navigation that swaps in a page showing other apps is told to load it as a document instead', async () => {
	expect((await fetch(`${origins.shop}${FRAGMENT_PATH_PREFIX}/joined`)).status).toBe(406);
	expect((await fetch(`${origins.shop}${FRAGMENT_PATH_PREFIX}/`)).status).toBe(200);
});

test('an app refuses page-parts values that are not served state, before decoding any', async () => {
	const forged = { version: 1, root: { $ref: 0 }, records: [{ id: 0, type: 'array-buffer', bytes: { length: 1e9 } }] };
	const answer = await fetch(`${origins.widget}/`, {
		method: 'POST',
		headers: { [PAGE_PARTS_HEADER]: '1' },
		body: JSON.stringify({ shared: [['shared:node_modules/@acme/state/cart.tsrx#cart/state:c', forged]] }),
	});
	expect(answer.status).toBe(500);
});

// CI's unit job installs Chromium and WebKit; Firefox runs where it is installed.
const browserTypes = [
	['chromium', chromium],
	['webkit', webkit],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
] as const;

for (const [label, type] of browserTypes) {
	test(`${label}: an app the page shows inside its own markup shares the page's state, both ways`, async () => {
		const { page, problems } = await open(type, '/joined');
		expect(await shown(page)).toEqual({ shop: '0', widget: '0' });
		await page.click('[data-app="shop"] > [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '1', widget: '1' });
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '6', widget: '6' });
		await page.click('[data-app="shop"] > [data-set]');
		await expect.poll(() => shown(page)).toEqual({ shop: '10', widget: '10' });
		expect(problems).toEqual([]);
		await page.close();
	});

	test(`${label}: an app the page shows is served the page's own values, so both agree from the first frame`, async () => {
		const { page, problems } = await open(type, '/seeded');
		expect(await shown(page)).toEqual({ shop: '3', widget: '3' });
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '8', widget: '8' });
		await page.click('[data-app="shop"] > [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '9', widget: '9' });
		expect(problems).toEqual([]);
		await page.close();
	});

	test(`${label}: a write in any app shows in every app, both ways, through the definition's own function`, async () => {
		const { page, problems } = await open(type, 'shop');
		expect(await shown(page)).toEqual({ shop: '0', widget: '0', badge: '0' });
		await page.click('[data-app="shop"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '1', widget: '1', badge: '1' });
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '6', widget: '6', badge: '6' });
		await page.click('[data-app="shop"] [data-set]');
		await expect.poll(() => shown(page)).toEqual({ shop: '10', widget: '10', badge: '10' });
		expect(problems).toEqual([]);
		await page.close();
	});

	test(`${label}: an app that has not started shows another app's write, and a reload starts every app again`, async () => {
		const { page, problems } = await open(type, 'shop');
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '5', widget: '5', badge: '5' });
		await page.reload();
		expect(await shown(page)).toEqual({ shop: '0', widget: '0', badge: '0' });
		await page.click('[data-app="shop"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '1', widget: '1', badge: '1' });
		expect(problems).toEqual([]);
		await page.close();
	});

	test(`${label}: an app built from another shape of the definition keeps its own and says so`, async () => {
		const { page, problems } = await open(type, 'mismatch');
		await page.click('[data-app="shop"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '1', widget: '0' });
		await page.click('[data-app="widget"] [data-add]');
		await expect.poll(() => shown(page)).toEqual({ shop: '1', widget: '5' });
		expect(problems.filter((problem) => problem.includes('MARKLESS_SHARED_SHAPE_MISMATCH'))).toHaveLength(1);
		await page.close();
	});
}
