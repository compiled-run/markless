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
	'components/jar.tsrx': `import { state } from '@markless/core';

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
	'pages/shelf/[id].tsrx': `import { state } from '@markless/core';
import { Dash, Dot, Jar } from '../../components/jar.tsrx';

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
	'pages/clock/[id].tsrx': `import { state } from '@markless/core';
import { Jar } from '../../components/jar.tsrx';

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
	// The browser never renders this one, so a landing needs none of its records.
	'components/panel.tsrx': `import { state } from '@markless/core';

export function Panel({ name }: { readonly name: string }) @{
	let open = state(false);

	<div>
		${latches}
	</div>
}
`,
	'pages/still/[id].tsrx': `import { state } from '@markless/core';
import { Jar } from '../../components/jar.tsrx';
import { Panel } from '../../components/panel.tsrx';

export default function Still({ params }: { readonly params: { readonly id: string } }) @{
	let added = state<string[]>([]);

	<main>
		<Panel name={params.id} />
		<ul>
			@for (const name of [params.id, ...added]; index place; key name) {
				<li><Jar name={name} place={place} /></li>
			}
		</ul>
		<button type="button" onClick={() => (added = [...added, 'new' + added.length])}>add</button>
	</main>
}
`,
	'pages/small.tsrx': `import { state } from '@markless/core';

export default function Small() @{
	let presses = state(0);

	<button type="button" onClick={() => presses++}>{'pressed ' + presses}</button>
}
`,
	'pages/about.tsrx': `export default function About() @{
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

const text = async (path: string) => (await fetch(`${server!.origin}${path}`)).text();
const script = (html: string, name: 'state' | 'view') =>
	new RegExp(`<script type="markless/${name}"[^>]*>([\\s\\S]*?)</script>`).exec(html)![1]!;

describe('a page served as references to its compiled records', () => {
	test('names only records its own route holds, and they read back in full', async () => {
		const route = asset.routes['pages/shelf/[id].tsrx'];
		expect(route?.length).toBeGreaterThan(0);
		const html = await text(`${FRAGMENT_PATH_PREFIX}/shelf/top`);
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
		const fills = routes.records['pages/shelf/[id].tsrx']!;
		expect(fills.length).toBeGreaterThan(0);
		const document = await text('/shelf/top');
		const about = await text(`${FRAGMENT_PATH_PREFIX}/about`);
		expect(document).not.toContain('"compiled":{');
		const preloaded = (html: string) => fills.filter((href) => html.includes(`rel="modulepreload" href="${href}"`));
		expect(preloaded(document)).toEqual([]);
		expect(preloaded(await text(`${FRAGMENT_PATH_PREFIX}/shelf/top`))).toEqual(fills);
		expect(routes.records['pages/about.tsrx'] ?? []).toSatisfy((files: string[]) =>
			files.every((href) => !about.includes(href)),
		);
	});

	test('a component the browser never renders is served its records, and no file holds them', async () => {
		const answer = JSON.parse(script(await text(`${FRAGMENT_PATH_PREFIX}/still/one`), 'view')) as {
			compiled?: { lists: Record<string, unknown[]> };
		};
		expect(answer.compiled).toBeDefined();
		const { chunks } = JSON.parse(
			await readFile(join(root, '.output/markless/build/byte-attribution.json'), 'utf8'),
		) as { chunks: Record<string, { modules: Array<[kind: string, id: string, bytes: number]> }> };
		const bytes = (name: string) =>
			Object.values(chunks)
				.flatMap(({ modules }) => modules)
				.filter(([, id]) => id.endsWith(`render-data-records:components/${name}.tsrx`))
				.reduce((sum, [, , size]) => sum + size, 0);
		expect(bytes('jar')).toBeGreaterThan(5000);
		expect(bytes('panel')).toBeLessThan(500);
	});

	test('records two components share are held once', () => {
		for (const sets of Object.values(asset.modules)) {
			const texts = sets.map((set) => JSON.stringify(set));
			expect(texts).toEqual([...new Set(texts)]);
		}
	});

	test('the page whose code holds no such records sends its own', async () => {
		expect(asset.routes['pages/about.tsrx']).toBeUndefined();
		// Its few records would save less than the code that fills them in.
		expect(asset.routes['pages/small.tsrx']).toBeUndefined();
		expect(await text(`${FRAGMENT_PATH_PREFIX}/small`)).not.toContain('"compiled":{');
		expect(await text('/about')).not.toContain('"compiled":{');
	});

	test('a document that starts by itself is served its records, and the same page swapped in refers to them', async () => {
		expect(await text('/clock/first')).not.toContain('"compiled":{');
		expect(await text(`${FRAGMENT_PATH_PREFIX}/clock/first`)).toContain('"compiled":{');
	});

	const engines: Array<[string, BrowserType]> = [
		['chromium', chromium],
		['webkit', webkit],
	];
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
