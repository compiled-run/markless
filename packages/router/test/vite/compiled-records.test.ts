import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit, type BrowserType } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { fillCompiledRecords } from '../../../serializer/src/compiled-records.ts';
import { decodeProtocolPayloadLists } from '../../../serializer/src/index.ts';
import { FRAGMENT_PATH_PREFIX } from '../../src/vite/fragment-navigation.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A built page names the records its components were compiled to instead of sending them; the page's own code writes
// them out before anything reads them, on the first press, on a move and on the way back.

const packagesRoot = resolve(import.meta.dirname, '../../..');

// Enough of them that naming the records pays for the code that fills them in.
const latches = Array.from({ length: 24 }, (_, at) => `<i class={open ? 'on' : 'off'} title={'latch ${at} ' + name} onClick={() => (open = !open)}></i>`).join('\n\t\t');

const files = {
	'components/jar.tsui': `import { state } from '@markless/core';

export function Jar({ name, place }: { readonly name: string; readonly place: number }) @{
	let open = state(false);

	<div>
		<button type="button" class="jar" title={'jar ' + name} onClick={() => (open = !open)}>{name + ' ' + place}</button>
		@if (open) {
			<p class="inside">{'inside ' + name}</p>
		} @else {
			<p class="lid">{'lid on ' + name}</p>
		}
		${latches}
	</div>
}

export function Dot() @{
	let lit = state(false);

	<b class="dot" onClick={() => (lit = !lit)}>
		@if (lit) {
			<u>lit</u>
		}
	</b>
}

export function Dash() @{
	let lit = state(false);

	<b class="dash" onClick={() => (lit = !lit)}>
		@if (lit) {
			<u>lit</u>
		}
	</b>
}
`,
	'pages/shelf/[id].tsui': `import { state } from '@markless/core';
import { Dash, Dot, Jar } from '../../components/jar.tsui';

const SHELVES: Record<string, string[]> = { top: ['plum', 'fig', 'pear'], low: ['oats', 'rye'] };

export default function Shelf({ params }: { readonly params: { readonly id: string } }) @{
	let added = state<string[]>([]);

	<main>
		<h1>{params.id}</h1>
		<ul>
			@for (const name of [...(SHELVES[params.id] ?? []), ...added]; index place; key name) {
				<li><Jar name={name} place={place} /><Dot /><Dash /></li>
			}
		</ul>
		<button type="button" id="add" onClick={() => (added = [...added, 'new' + added.length])}>add</button>
		<a href={params.id === 'top' ? '/shelf/low' : '/shelf/top'}>other shelf</a>
	</main>
}
`,
	'pages/clock/[id].tsui': `import { state } from '@markless/core';
import { Jar } from '../../components/jar.tsui';

export default function Clock({ params }: { readonly params: { readonly id: string } }) @{
	let more = state<string[]>([]);

	<main onIdle={() => (more = ['added'])}>
		<ul>
			@for (const name of [params.id, ...more]; index place; key name) {
				<li><Jar name={name} place={place} /></li>
			}
		</ul>
	</main>
}
`,
	'pages/small.tsui': `import { state } from '@markless/core';

export default function Small() @{
	let presses = state(0);

	<button type="button" onClick={() => presses++}>{'pressed ' + presses}</button>
}
`,
	'pages/about.tsui': `export default function About() @{
	<p>about</p>
}
`,
};

type Asset = { routes: Record<string, string[]>; modules: Record<string, Array<Record<string, unknown>>> };

let root = '';
let server: BuiltServer | undefined;
let asset: Asset;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-compiled-records-'));
	for (const [name, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, name)), { recursive: true });
		await writeFile(join(root, name), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await buildFixture({ root });
	asset = JSON.parse(await readFile(join(root, '.output/markless/build/compiled-records.json'), 'utf8')) as Asset;
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
}, 240_000);

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

const RECORDS_HEADER = 'x-markless-records';
const text = async (path: string, headers: Record<string, string> = {}) => (await fetch(`${server!.origin}${path}`, { headers })).text();
const recordsFiles = async (): Promise<Record<string, string[]>> =>
	JSON.parse(await readFile(join(root, '.output/markless/build/router-client-manifest.json'), 'utf8')).routes.records;
/** A page fetch from a browser that has loaded the route's records files. */
const holding = async (route: string) => ({ [RECORDS_HEADER]: (await recordsFiles())[route]!.join(' ') });
const script = (html: string, name: 'state' | 'view') =>
	new RegExp(`<script type="markless/${name}"[^>]*>([\\s\\S]*?)</script>`).exec(html)![1]!;

describe('a page served as references to its compiled records', () => {
	test('names only records its own route holds, and they read back in full', async () => {
		const route = asset.routes['pages/shelf/[id].tsui'];
		expect(route?.length).toBeGreaterThan(0);
		const html = await text(`${FRAGMENT_PATH_PREFIX}/shelf/top`, await holding('pages/shelf/[id].tsui'));
		for (const name of ['state', 'view'] as const) {
			const served = script(html, name);
			const { compiled } = JSON.parse(served) as { compiled?: { keys: string[] } };
			expect(route).toEqual(expect.arrayContaining(compiled!.keys));
			const records = decodeProtocolPayloadLists(
				`markless/${name}`,
				JSON.parse(fillCompiledRecords(served, (key) => asset.modules[key])),
			) as Record<string, Array<Record<string, unknown>>>;
			expect(records).not.toHaveProperty('compiled');
			if (name === 'state')
				expect(records.computed!.every((record) => typeof record.graphNodeId === 'string')).toBe(true);
		}
	});

	test('a first document is served its records and preloads no code to fill them in; a page moved to in place preloads it', async () => {
		const { routes } = JSON.parse(await readFile(join(root, '.output/markless/build/router-client-manifest.json'), 'utf8')) as {
			routes: { records: Record<string, string[]> };
		};
		const fills = routes.records['pages/shelf/[id].tsui']!;
		expect(fills.length).toBeGreaterThan(0);
		const document = await text('/shelf/top');
		const about = await text(`${FRAGMENT_PATH_PREFIX}/about`);
		expect(document).not.toContain('"compiled":{');
		const preloaded = (html: string) => fills.filter((href) => html.includes(`rel="modulepreload" href="${href}"`));
		expect(preloaded(document)).toEqual([]);
		expect(preloaded(await text(`${FRAGMENT_PATH_PREFIX}/shelf/top`))).toEqual(fills);
		expect(routes.records['pages/about.tsui'] ?? []).toSatisfy((files: string[]) =>
			files.every((href) => !about.includes(href)),
		);
	});

	test('only a route that names records ships the code that reads them', async () => {
		const { routes } = JSON.parse(await readFile(join(root, '.output/markless/build/router-client-manifest.json'), 'utf8')) as {
			routes: { records: Record<string, string[]> };
		};
		expect(Object.keys(routes.records).sort()).toEqual(['pages/clock/[id].tsui', 'pages/shelf/[id].tsui']);
		const { chunks } = JSON.parse(await readFile(join(root, '.output/markless/build/byte-attribution.json'), 'utf8')) as {
			chunks: Record<string, { modules: Array<[string, string, number]> }>;
		};
		const modules = Object.values(chunks).flatMap((chunk) => chunk.modules.map(([, id]) => id));
		const records = modules.filter((id) => id.includes('render-data-records:')).map((id) => decodeURIComponent(id.split('render-data-records:')[1]!));
		expect(records.sort()).toEqual(['pages/clock/[id].tsui', 'pages/shelf/[id].tsui']);
	});

	test('the page whose code holds no such records sends its own', async () => {
		expect(asset.routes['pages/about.tsui']).toBeUndefined();
		// Its few records would save less than the code that fills them in.
		expect(asset.routes['pages/small.tsui']).toBeUndefined();
		expect(await text(`${FRAGMENT_PATH_PREFIX}/small`)).not.toContain('"compiled":{');
		expect(await text('/about')).not.toContain('"compiled":{');
	});

	test('a document that starts by itself is served its records, and the same page swapped in refers to them', async () => {
		expect(await text('/clock/first')).not.toContain('"compiled":{');
		expect(await text(`${FRAGMENT_PATH_PREFIX}/clock/first`, await holding('pages/clock/[id].tsui'))).toContain('"compiled":{');
	});

	test('an answer names records only to a browser that has loaded all of their files, and varies on that', async () => {
		const files = (await recordsFiles())['pages/shelf/[id].tsui']!;
		const url = `${server!.origin}${FRAGMENT_PATH_PREFIX}/shelf/top`;
		const ask = (held?: string) => fetch(url, held === undefined ? {} : { headers: { [RECORDS_HEADER]: held } });
		for (const held of [undefined, '/other.js', files.slice(1).join(' '), files.map((file) => `${file}x`).join(' ')])
			expect(await (await ask(held)).text()).not.toContain('"compiled":{');
		const named = await ask(['/other.js', ...files].join(' '));
		expect(named.headers.get('vary')).toContain(RECORDS_HEADER);
		expect(await named.text()).toContain('"compiled":{');
	});

	const engines: Array<[string, BrowserType]> = [
		['chromium', chromium],
		['webkit', webkit],
	];
	test.each(engines)('a page shows while its records file is still on its way, and the next answer names what that file brought in %s', async (_name, type) => {
		const files = (await recordsFiles())['pages/shelf/[id].tsui']!;
		const browser = await launchBrowser(type);
		try {
			const page = await browser.newPage();
			let release!: () => void;
			const released = new Promise<void>((done) => (release = done));
			let asked = 0;
			await page.route(
				(url) => files.includes(url.pathname),
				async (route) => {
					asked += 1;
					await released;
					await route.continue();
				},
			);
			const answers: Promise<string>[] = [];
			page.on('response', (response) => {
				if (new URL(response.url()).pathname.startsWith(`${FRAGMENT_PATH_PREFIX}/`)) answers.push(response.text().catch(() => ''));
			});
			const jars = () => page.locator('.jar').allTextContents();
			await page.goto(`${server!.origin}/shelf/top`);
			await page.locator('.jar').first().click();
			await page.getByRole('link', { name: 'other shelf' }).click();
			await expect.poll(jars).toEqual(['oats 0', 'rye 1']);
			await page.locator('.jar').first().click();
			await expect.poll(() => page.locator('.inside').allTextContents()).toEqual(['inside oats']);
			await expect.poll(() => asked).toBe(files.length);
			expect((await Promise.all(answers)).join()).not.toContain('"compiled":{');

			release();
			await page.waitForFunction((files) => files.every((file) => performance.getEntriesByName(new URL(file, location.href).href).length > 0), files);
			// A page kept from before the file came would hide the answer this asks about.
			const answer = page.waitForResponse((response) => (response.request().headers()[RECORDS_HEADER] ?? '') !== '');
			await page.evaluate(() => document.querySelector('a')!.setAttribute('href', '/shelf/top?again'));
			await page.getByRole('link', { name: 'other shelf' }).click();
			expect(await (await answer).text()).toContain('"compiled":{');
			await expect.poll(jars).toEqual(['plum 0', 'fig 1', 'pear 2']);
			await page.locator('.jar').last().click();
			await expect.poll(() => page.locator('.inside').allTextContents()).toEqual(['inside pear']);
		} finally {
			await browser.close();
		}
	}, 60_000);

	test.each(engines)('a page fetched by a resting mouse shows at the press while its records file is on its way in %s', async (_name, type) => {
		const files = (await recordsFiles())['pages/shelf/[id].tsui']!;
		const browser = await launchBrowser(type);
		try {
			const page = await browser.newPage();
			await page.route(
				(url) => files.includes(url.pathname),
				() => {},
			);
			// Idle time may fetch the page before the mouse does, and the press on the jar cancels that fetch if it is still arriving: only one that ended counts.
			const fetched = page.waitForEvent('requestfinished', (request) => new URL(request.url()).pathname.startsWith(`${FRAGMENT_PATH_PREFIX}/`));
			await page.goto(`${server!.origin}/shelf/top`);
			await page.locator('.jar').first().click();
			const link = page.getByRole('link', { name: 'other shelf' });
			await link.hover();
			await fetched;
			await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));
			await link.click();
			await expect.poll(() => page.locator('.jar').allTextContents()).toEqual(['oats 0', 'rye 1']);
		} finally {
			await browser.close();
		}
	}, 60_000);

	test.each(engines)('answers the first press, a move, the way back and a new row in %s', async (_name, type) => {
		const browser = await launchBrowser(type);
		try {
			const page = await browser.newPage();
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(error.message));
			const text = (selector: string) => page.locator(selector).allTextContents();
			await page.goto(`${server!.origin}/shelf/top`);
			await page.locator('.jar').nth(1).click();
			await expect.poll(() => text('.inside')).toEqual(['inside fig']);
			await expect.poll(() => text('.lid')).toEqual(['lid on plum', 'lid on pear']);

			await page.getByRole('link', { name: 'other shelf' }).click();
			await expect.poll(() => text('.jar')).toEqual(['oats 0', 'rye 1']);
			await page.locator('.jar').first().click();
			await expect.poll(() => text('.inside')).toEqual(['inside oats']);
			await page.locator('#add').click();
			await expect.poll(() => text('.jar')).toEqual(['oats 0', 'rye 1', 'new0 2']);
			await page.locator('.jar').last().click();
			await expect.poll(() => text('.inside')).toEqual(['inside oats', 'inside new0']);

			await page.goBack();
			await expect.poll(() => text('.jar')).toEqual(['plum 0', 'fig 1', 'pear 2']);
			await page.locator('.jar').last().click();
			await expect.poll(() => text('.inside')).toContain('inside pear');
			expect(errors).toEqual([]);
		} finally {
			await browser.close();
		}
	}, 60_000);
});
