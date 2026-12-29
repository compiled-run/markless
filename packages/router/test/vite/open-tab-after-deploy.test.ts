import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { chromium, firefox, webkit, type Page } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const files = {
	'api/save.post.ts': `import type { EndpointHttpContext } from '@markless/router';
export default async function save({ request }: EndpointHttpContext) {
	const text = (await request.formData()).get('text');
	return Response.redirect(new URL('/other?q=' + text, request.url), 303);
}
`,
	'pages/index.tsui': `import { computed, state } from '@markless/core';
export default function Home() @{
	let count = state(0);
	let draft = state('');
	const rows = state(['one']);
	let stays = state(false);
	const late = computed(async () => 'late');
	<main>
		<button data-count onClick={() => count++}>count {count}</button>
		<input data-draft value={draft} onInput={(event) => (draft = event.currentTarget.value)} />
		<p data-echo>{draft}</p>
		<button data-row onClick={() => rows.push('two')}>row</button>
		<ul>@for (const row of rows; key row) { <li>{row}</li> }</ul>
		@try { <p>{late}</p> } @pending { <p>loading</p> }
		<a data-link href="/other?q=link" onClick={() => count++}>Other</a>
		<form data-guarded action="/other" onSubmit={(event) => { if (stays) event.preventDefault(); count++; }}><input name="q" /><button>Go</button></form>
		<button type="button" onClick={() => (stays = !stays)}>stay</button>
		<form data-save method="post" action="/api/save"><input name="text" /><button>Save</button></form>
		<form data-search method="get" action="/other"><input name="q" /><button>Search</button></form>
	</main>
}
`,
	'pages/other.tsui': `export default function Other({ url }: { readonly url: URL }) @{
	<main><h1 data-q>{url.searchParams.get('q')}</h1></main>
}
`,
};
const roots: string[] = [];

async function build(options?: Record<string, unknown>) {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-open-tab-')));
	roots.push(root);
	for (const [file, text] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), text);
	}
	await cp(
		resolve(import.meta.dirname, '../fixtures/prerender-app/document.tsui'),
		join(root, 'document.tsui'),
	);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root, build: options });
	return join(root, '.output/server/index.mjs');
}

let builds: { readonly old: string; readonly next: string };
beforeAll(async () => {
	// Unminified, the same app has other content in every file, so none of the old names is left.
	const [old, next] = await Promise.all([build(), build({ minify: false })]);
	builds = { old, next };
});
afterAll(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))));

/** Opens the page while the first build is live, and replaces that build before any of its scripts has arrived. */
async function openThenDeploy(type: typeof chromium) {
	// On all addresses, another program could take the same port on 127.0.0.1 and answer instead.
	const env = { ...process.env, HOST: '127.0.0.1' };
	const [old, next] = await Promise.all([
		startBuiltServer(builds.old, { env }),
		startBuiltServer(builds.next, { env }),
	]);
	let deploy!: () => void;
	const deployed = new Promise<void>((resolve) => (deploy = resolve));
	let live = old;
	const front = createServer(async (asked, answer) => {
		if (asked.url!.startsWith('/build/')) await deployed;
		const { port } = new URL(live.origin);
		asked.pipe(
			request(
				{
					host: '127.0.0.1',
					port,
					method: asked.method,
					path: asked.url,
					headers: asked.headers,
				},
				(served) => {
					answer.writeHead(served.statusCode!, served.headers);
					served.pipe(answer);
				},
			).on('error', () => answer.destroy()),
		);
	});
	await new Promise<void>((ready) => front.listen(0, '127.0.0.1', ready));
	const browser = await launchBrowser(type);
	const tab = await browser.newPage();
	const documents: string[] = [];
	tab.on('request', (sent) => {
		if (sent.isNavigationRequest())
			documents.push(`${sent.method()} ${new URL(sent.url()).pathname}`);
	});
	await tab.goto(`http://127.0.0.1:${(front.address() as AddressInfo).port}/`, {
		waitUntil: 'commit',
	});
	await tab.waitForSelector('[data-search] button');
	live = next;
	deploy();
	await tab.waitForLoadState('load');
	documents.length = 0;
	return {
		tab,
		documents,
		async close() {
			await browser.close();
			front.closeAllConnections();
			front.close();
			await Promise.all([old.close('SIGKILL'), next.close('SIGKILL')]);
		},
	};
}

const browsers = [chromium, webkit, firefox].filter(
	(type) => type !== firefox || existsSync(type.executablePath()),
);
const each = browsers.map((type) => [type.name(), type] as const);
const shows = (tab: Page, selector: string) =>
	expect.poll(() => tab.textContent(selector).catch(() => undefined), { timeout: 10_000 });

test.for(each)(
	'%s: typing in a plain field keeps the page after a deploy removed its code, and a button loads it again once and works',
	async ([, type]) => {
		const page = await openThenDeploy(type);
		try {
			await page.tab.fill('[data-search] input', 'typed');
			await page.tab.waitForLoadState('networkidle');
			expect(page.documents).toEqual([]);
			const again = page.tab.waitForEvent('load');
			await page.tab.click('[data-count]');
			await again;
			await page.tab.click('[data-count]');
			await shows(page.tab, '[data-count]').toBe('count 1');
			await page.tab.fill('[data-draft]', 'words');
			await shows(page.tab, '[data-echo]').toBe('words');
			expect(page.documents).toEqual(['GET /']);
		} finally {
			await page.close();
		}
	},
);

test.for(each)(
	'%s: a link or a form whose code a deploy removed goes where it leads, once',
	async ([, type]) => {
		for (const [act, shown, documents] of [
			[(tab: Page) => tab.click('[data-link]'), 'link', ['GET /other']],
			[(tab: Page) => send(tab, '[data-search]'), 'typed', ['GET /other']],
			[(tab: Page) => send(tab, '[data-guarded]'), 'typed', ['GET /other']],
			[(tab: Page) => send(tab, '[data-save]'), 'typed', ['POST /api/save', 'GET /other']],
		] as const) {
			const page = await openThenDeploy(type);
			try {
				await act(page.tab);
				await shows(page.tab, '[data-q]').toBe(shown);
				await page.tab.waitForLoadState('networkidle');
				expect(page.documents).toEqual(documents);
			} finally {
				await page.close();
			}
		}
	},
);

async function send(tab: Page, form: string) {
	await tab.fill(`${form} input`, 'typed');
	await tab.click(`${form} button`);
}
