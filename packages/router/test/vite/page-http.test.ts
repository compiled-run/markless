import { request } from 'node:http';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import {
	IN_PLACE_LOCATION_HEADER,
	IN_PLACE_REQUEST_HEADER,
} from '../../../web/src/fns/in-place-headers.ts';
import { FRAGMENT_REGION_END, fragmentRequestUrl } from '../../src/vite/fragment-navigation.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A built router app whose pages read the server-only `http` prop, plus the app files the "Load data for a page" docs show.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const dataDocs = resolve(packagesRoot, '../website/pages/router/data.mdx');
// Loads the docs' `server/teas.ts` the way the text beside it says.
const ALL_TEAS_PAGE = `import { computed } from '@markless/core';
import { allTeas } from '../server/teas.ts';

export default function AllTeas() @{
	const teas = computed(async () => allTeas());

	@try {
		<p>{teas.length} teas</p>
	} @pending {
		<p>Looking</p>
	}
}
`;
const roots: string[] = [];
let origin = '';
let publicDir = '';
let close: (() => void) | undefined;

async function fixtureCopy(): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-page-http-app-'));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/page-http-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await symlink(
		resolve(packagesRoot, '../node_modules/vite-plus'),
		join(root, 'node_modules/vite-plus'),
		'dir',
	);
	for (const [file, source] of await docsAppFiles()) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'data'), { recursive: true });
	await writeFile(
		join(root, 'data/teas.json'),
		JSON.stringify([{ name: 'green' }, { name: 'mint' }]),
	);
	await writeFile(join(root, 'pages/all-teas.tsui'), ALL_TEAS_PAGE);
	return root;
}

// Every titled fence outside a <Code> playground on the docs page is a file of the app it describes.
async function docsAppFiles(): Promise<Map<string, string>> {
	const files = new Map<string, string>();
	const lines = (await readFile(dataDocs, 'utf8')).split('\n');
	let playground = false;
	for (let at = 0; at < lines.length; at++) {
		const line = lines[at]!.trim();
		if (line.startsWith('<Code')) playground = true;
		if (line === '</Code>') playground = false;
		const title = /^```\w+ title="([^"]+)"$/.exec(line)?.[1];
		if (!title || playground) continue;
		const body: string[] = [];
		for (at++; lines[at]!.trim() !== '```'; at++) body.push(lines[at]!);
		expect(files.has(title), `two fences on the docs page are titled ${title}`).toBe(false);
		files.set(title, `${body.join('\n')}\n`);
	}
	return files;
}

async function build(root: string): Promise<void> {
	await buildFixture({
		root,
		configFile: join(root, 'vite.config.ts'),
	});
}

beforeAll(async () => {
	const root = await fixtureCopy();
	await build(root);
	publicDir = join(root, '.output/public');
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		cwd: root,
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	close = () => server.close();
}, 240_000);

afterAll(async () => {
	close?.();
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

test('a page for a missing record answers 404 with its own body and headers', async () => {
	const response = await fetch(`${origin}/invoices/missing`, {
		headers: { cookie: 'session=top-secret' },
	});
	const html = await response.text();

	expect(response.status).toBe(404);
	expect(response.headers.get('x-invoice')).toBe('missing');
	expect(response.headers.get('cache-control')).toBe('no-store');
	expect(html).toContain('No invoice missing');
	expect(html).toContain('<p data-request-id="">mw-1</p>');
	const payload = /<script type="markless\/state">(.*?)<\/script>/.exec(html)?.[1] ?? '';
	expect(payload).toContain('["params",');
	expect(payload).not.toContain('"http"');
	expect(html).not.toContain('top-secret');
});

test('a page for a present record answers 200 with the header it set', async () => {
	const response = await fetch(`${origin}/invoices/7`);

	expect(response.status).toBe(200);
	expect(response.headers.get('x-invoice')).toBe('7');
	// The page shows the request id middleware set, so it is this visitor's own.
	expect(response.headers.get('cache-control')).toBe('private');
	expect(await response.text()).toContain('Invoice INV-0007');
});

test("the 404 page for an unknown path keeps the middleware's headers and cookies", async () => {
	const response = await fetch(`${origin}/no-such-page`);

	expect(response.status).toBe(404);
	expect(await response.text()).toContain('Page not found');
	expect(response.headers.get('x-request-id')).toBe('mw-1');
	expect(response.headers.getSetCookie()).toEqual(['visit=mw-1; Path=/; HttpOnly']);
});

test("a page keeps the middleware's headers and cookies", async () => {
	const response = await fetch(`${origin}/invoices/7`);

	expect(response.status).toBe(200);
	expect(response.headers.get('x-request-id')).toBe('mw-1');
	expect(response.headers.getSetCookie()).toEqual(['visit=mw-1; Path=/; HttpOnly']);
});

test('middleware sees the page path a navigation fetch names, so a page guard also guards its fragment', async () => {
	const response = await fetch(fragmentRequestUrl(`${origin}/invoices/7`));

	expect(response.headers.get('x-middleware-path')).toBe('/invoices/7');
	const html = await response.text();
	expect(html).toContain('Invoice INV-0007');
	expect(html).toContain(FRAGMENT_REGION_END);
});

test('a status write after the response started streaming raises the named error', async () => {
	const response = await fetch(`${origin}/late`);
	expect(response.status).toBe(200);
	const reader = response.body!.getReader();
	const decoder = new TextDecoder();
	let html = '';
	while (!html.includes('data-pending')) {
		const chunk = await reader.read();
		expect(chunk.done).toBe(false);
		html += decoder.decode(chunk.value, { stream: true });
	}

	expect(await (await fetch(`${origin}/api/release-late-write`)).json()).toEqual({
		released: true,
	});
	for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read())
		html += decoder.decode(chunk.value, { stream: true });

	expect(html).toContain('MARKLESS_ROUTER_RESPONSE_COMMITTED');
});

test('a page that looks its record up asynchronously sets its status from the page body, before the first byte', async () => {
	const missing = await fetch(`${origin}/orders/999`);
	const missingHtml = await missing.text();
	expect(missing.status).toBe(404);
	expect(missingHtml).toContain('No such order');
	expect(missingHtml).not.toContain('data-pending');

	const present = await fetch(`${origin}/orders/7`);
	const presentHtml = await present.text();
	expect(present.status).toBe(200);
	expect(presentHtml).toContain('Order seven');
	expect(presentHtml).not.toContain('data-pending');
});

test('a page body redirects from an asynchronously loaded record the same way', async () => {
	const moved = await fetch(`${origin}/orders/old`, { redirect: 'manual' });
	expect(moved.status).toBe(303);
	expect(moved.headers.get('location')).toBe('/orders/7');
});

/** Asks as a proxy does that takes the visitor's https and speaks http to the app. */
const behindProxy = (path: string, method = 'GET', headers: Record<string, string> = {}) =>
	new Promise<Record<string, string | string[] | undefined>>((done, fail) => {
		request(
			origin + path,
			{ method, headers: { host: 'shop.example', 'x-forwarded-proto': 'https', ...headers } },
			(answer) => {
				answer.resume();
				done({ status: String(answer.statusCode), ...answer.headers });
			},
		)
			.once('error', fail)
			.end();
	});

test('a redirect to a page of this site names only the path, so behind a proxy it stays on https', async () => {
	expect(await behindProxy('/moved')).toMatchObject({ status: '303', location: '/orders/7' });
	expect(await behindProxy('/old-orders')).toMatchObject({
		status: '302',
		location: '/orders/7?from=old#top',
	});
	const leave = (to: string, headers?: Record<string, string>) =>
		behindProxy(`/api/leave?to=${encodeURIComponent(to)}`, 'POST', headers);
	expect(await leave('/orders/7')).toMatchObject({ status: '303', location: '/orders/7' });
	expect(await leave('/orders/7', { [IN_PLACE_REQUEST_HEADER]: '1' })).toMatchObject({
		status: '200',
		[IN_PLACE_LOCATION_HEADER]: '/orders/7',
	});
	for (const kept of [
		'https://pay.example/checkout?order=7',
		'https://shop.example/orders/7',
		'http://shop.example//pay.example/',
	])
		expect(await leave(kept)).toMatchObject({ status: '303', location: kept });
});

test('a page whose status depends on a value that fails to load answers 500', async () => {
	const broken = await fetch(`${origin}/orders/broken`);
	expect(broken.status).toBe(500);
	expect(await broken.text()).not.toContain('No such order');
});

test('a branch decided by http serves its arm from the server and ships none of http', async () => {
	const allowed = await fetch(`${origin}/admin`);
	const html = await allowed.text();
	expect(allowed.status).toBe(200);
	expect(html).toContain('Signed in as mw-1.');
	expect(html).not.toContain('data-forbidden');
	expect(html).not.toMatch(/searchParams|"locals"|visit=mw-1/);

	const refused = await fetch(`${origin}/admin?forbidden`);
	const refusedHtml = await refused.text();
	expect(refused.status).toBe(403);
	expect(refusedHtml).toContain('Guides only');
	expect(refusedHtml).not.toContain('Signed in as');
});

// The built server adds accept-encoding itself when it compresses.
const varies = (response: Response) => response.headers.get('vary')?.split(/,\s*/) ?? [];

// A page, its in-app navigation fetch, and the same fetch made ahead of a press.
async function visitorResponses(path: string): Promise<Response[]> {
	const init = { headers: { cookie: 'session=visitor-a', 'accept-language': 'fr' } };
	return Promise.all([
		fetch(`${origin}${path}`, init),
		fetch(fragmentRequestUrl(`${origin}${path}`), init),
		fetch(fragmentRequestUrl(`${origin}${path}`), {
			headers: { ...init.headers, purpose: 'prefetch' },
		}),
	]);
}

test.each([
	['a cookie', '/visitor/cookie', 'Welcome back'],
	['a request header', '/visitor/header', '<p>fr</p>'],
	['middleware locals', '/visitor/locals', '<p>mw-1</p>'],
	['storage()', '/visitor/storage', 'light'],
	['middleware locals in its document', '/visitor/document', 'The document reads the visitor'],
])(
	'a page that reads %s is private to the visitor, as are its navigation and prefetch',
	async (_read, path, shown) => {
		for (const response of await visitorResponses(path)) {
			expect(response.status).toBe(200);
			expect(await response.text()).toContain(shown);
			expect(response.headers.get('cache-control')).toBe('private');
			expect(varies(response)).toContain('cookie');
		}
	},
);

test('a page that reads nothing about the visitor keeps the headers it had', async () => {
	for (const response of await visitorResponses('/visitor/nothing')) {
		expect(response.status).toBe(200);
		expect(await response.text()).toContain('/visitor/nothing');
		expect(response.headers.get('cache-control')).toBeNull();
		expect(varies(response)).not.toContain('cookie');
		expect(response.headers.get('x-nothing')).toBe('read');
	}
});

test("a page's own Cache-Control wins over the private default", async () => {
	for (const response of await visitorResponses('/visitor/chosen')) {
		expect(await response.text()).toContain('<p>mw-1</p>');
		expect(response.headers.get('cache-control')).toBe('public, max-age=60');
	}
});

test('a read of middleware locals in an arm that settles after the headers went out still marks the page private', async () => {
	const response = await fetch(`${origin}/visitor/late`);
	expect(response.headers.get('cache-control')).toBe('private');
	expect(varies(response)).toContain('cookie');
	const reader = response.body!.getReader();
	const decoder = new TextDecoder();
	let html = '';
	while (!html.includes('data-pending')) {
		const chunk = await reader.read();
		expect(chunk.done).toBe(false);
		html += decoder.decode(chunk.value, { stream: true });
	}
	expect(await (await fetch(`${origin}/api/release-visitor-arm`)).json()).toEqual({
		released: true,
	});
	for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read())
		html += decoder.decode(chunk.value, { stream: true });
	expect(html).toContain('<p>mw-1</p><p>yes</p>');
});

test('a page whose browser code reads http does not build', async () => {
	const root = await fixtureCopy();
	await writeFile(
		join(root, 'pages/leak.tsui'),
		`import type { PageProps } from '@markless/router';

export default function Leak({ http }: PageProps) @{
	<button type="button" onClick={() => console.log(http.request.headers.get('cookie'))}>Leak</button>
}
`,
	);

	await expect(buildFixture({ root })).rejects.toThrow(/MARKLESS_SERVER_ONLY_PROP_BROWSER_READ/);
}, 240_000);

test('the page the docs open with builds and loads what its address names', async () => {
	expect([...(await docsAppFiles()).keys()]).toEqual([
		'pages/teas/[name].tsui',
		'server/teas.ts',
	]);
	const html = await (await fetch(`${origin}/teas/green`)).text();
	expect(html.replace(/<!--.*?-->/g, '')).toContain('2 minutes at 80°C');
	expect(html).toContain('href="/teas/builders"');
});

test("the docs' server file loads for its page, and no file the browser can ask for holds it", async () => {
	const html = await (await fetch(`${origin}/all-teas`)).text();
	expect(html.replace(/<!--.*?-->/g, '')).toContain('<p>2 teas</p>');
	const scripts = (await readdir(publicDir, { recursive: true })).filter((file) =>
		file.endsWith('.js'),
	);
	expect(scripts.length).toBeGreaterThan(0);
	for (const file of scripts)
		expect(await readFile(join(publicDir, file), 'utf8'), file).not.toContain('teas.json');
});

test("a page that loads through a signed-in session keeps the visitor's cookie on both sides", async () => {
	const signedIn = await fetch(`${origin}/recipes/lemon-cake`, {
		headers: { cookie: 'session=top-secret' },
	});
	const html = await signedIn.text();
	expect(signedIn.status).toBe(200);
	expect(html).toContain('<p>Lovely and lemony</p><p>Too sweet for me</p>');
	expect(html).not.toContain('Sign in to read reviews.');
	expect(await (await fetch(`${origin}/recipes/lemon-cake`)).text()).toContain(
		'Sign in to read reviews.',
	);
	expect((await fetch(`${origin}/api/reviews/lemon-cake?page=2`)).status).toBe(401);

	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext();
		await context.addCookies([{ name: 'session', value: 'top-secret', url: origin }]);
		const tab = await context.newPage();
		const errors: string[] = [];
		tab.on('pageerror', (error) => errors.push(String(error)));
		await tab.goto(`${origin}/recipes/lemon-cake`);
		await tab.getByText('Lovely and lemony').waitFor();
		await tab.getByRole('button', { name: 'Older reviews' }).click();
		await tab.getByText('Needs more zest').waitFor();
		expect(await tab.locator('main p').allInnerTexts()).toEqual([
			'Made it twice',
			'Needs more zest',
		]);
		expect(errors).toEqual([]);
	} finally {
		await browser.close();
	}
});
