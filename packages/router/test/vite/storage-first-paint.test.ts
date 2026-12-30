import { createServer, type Server } from 'node:http';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A visitor saved "night"; the pages are built ahead of time with the starting value "day". Every spot
// shows the saved value in every frame, no bundled code runs until the visitor acts, and the first
// interaction finds the page as a render for "night" would have left it.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let app: BuiltServer;
let proxy: { readonly origin: string; readonly close: () => Promise<void> };

const controls = `<button type="button" data-toggle onClick={() => (mode = mode === 'day' ? 'night' : 'day')}>Switch</button>
		<button type="button" data-read onClick={() => (seen = mode)}>Read</button>
		<output data-seen>{seen}</output>`;

const pageSource = (body: string, declarations = '', imports = '') => `import { computed, state, storage } from '@markless/core';
${imports}
export default function Page() @{
	let mode = storage('mode', 'day');
	let seen = state('');
	${declarations}
	<main>
		${controls}
		${body}
	</main>
}
`;

const pages: Record<string, string> = {
	theme: pageSource(
		`<div data-spot class={mode} aria-pressed={mode === 'night'}><span>{label}</span>@if (mode === 'night') { <i>moon</i> }</div>`,
		"const label = computed(() => (mode === 'night' ? 'Night' : 'Day'));",
	),
	values: pageSource(
		`<p data-spot title={mode} style={{ color: mode === 'night' ? 'white' : 'black' }}>{mode}</p>
		<button type="button" data-spot disabled={mode === 'night'}>{icon}</button>
		<Badge mode={mode} />
		<Label />
		<select data-select value={mode}><option value="day">Day</option><option value="night">Night</option><option value="dusk">Dusk</option></select>`,
		"const icon = computed(() => ({ night: 'moon', day: 'sun' })[mode] ?? 'none');",
		"import Badge from '../../src/badge.tsui';\nimport Label from '../../src/label.tsui';",
	),
	branches: pageSource(
		`@if (mode === 'night') { <p data-spot>Moon</p> } @else if (mode === 'dusk') { <p data-spot>Dusk</p> } @else { <p data-spot>Sun</p> }
		@switch (mode) { @case 'night': { <b data-spot>N</b> } @default: { <b data-spot>D</b> } }
		@if (mode !== 'day') { <section data-spot><Label /></section> }
		<svg data-svg width="10" height="10">@if (mode === 'night') { <circle r="4" cx="5" cy="5" /> }</svg>`,
		'',
		"import Label from '../../src/label.tsui';",
	),
	shared: `import Bar from '../../src/bar.tsui';
import Label from '../../src/label.tsui';

export default function Page() @{
	<main>
		<Bar />
		<Label />
	</main>
}
`,
	list: pageSource(
		'<ul data-spot>@for (const icon of icons; key icon) { <li>{icon}</li> }</ul>',
		"const icons = computed(() => (mode === 'night' ? ['moon', 'stars'] : ['sun']));",
	),
	menu: pageSource(
		`<select data-select value={mode} onChange={(event) => (mode = event.currentTarget.value)}><option value="day">Day</option><option value="night">Night</option></select>
		<input type="checkbox" checked={mode === 'night'} onChange={(event) => (mode = event.currentTarget.checked ? 'night' : 'day')} />`,
	),
	plain: `export default function Page() @{
	<main><p data-spot>Plain page</p></main>
}
`,
};

const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'document.tsui': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`,
	'src/badge.tsui': `export default function Badge({ mode }: { readonly mode: string }) @{
	<b data-spot>{mode}</b>
}
`,
	'src/label.tsui': `import { storage } from '@markless/core';

export default function Label() @{
	let mode = storage('mode', 'day');
	<em data-spot>{mode}</em>
}
`,
	'src/bar.tsui': `import { storage } from '@markless/core';

export default function Bar() @{
	let mode = storage('mode', 'day');
	<header data-spot class={mode}>
		<button type="button" data-toggle onClick={() => (mode = mode === 'day' ? 'night' : 'day')}>Switch</button>
	</header>
}
`,
	...Object.fromEntries(
		Object.entries(pages).flatMap(([name, source]) => [
			[`pages/pre/${name}.tsui`, source],
			[`pages/visit/${name}.tsui`, source],
		]),
	),
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-storage-first-paint-'));
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({
			root,
			nitro: {
				routeRules: Object.fromEntries(Object.keys(pages).map((name) => [`/pre/${name}`, { prerender: true }])),
			},
		});
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	proxy = await throttlingProxy(app.origin);
}, 300_000);

afterAll(async () => {
	await proxy?.close();
	await app?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

// What a frame shows: every spot's tag, class, state attributes, style and text, or that it is hidden.
const probe = `(() => {
	const main = document.querySelector('main');
	if (!main) return null;
	return [...main.querySelectorAll('[data-spot]')].map((e) => {
		if (!e.getClientRects().length) return '';
		if (getComputedStyle(e).visibility === 'hidden') return 'hidden';
		return [e.tagName, e.className, e.title, e.getAttribute('aria-pressed'), e.hasAttribute('disabled'), e.style.color, e.textContent.trim()].join('/');
	}).join(' | ');
})()`;
// Runs before any page script: requestAnimationFrame fires right before each frame is painted.
const sampler = `(() => {
	const frames = (window.__frames = []);
	const tick = () => { frames.push(${probe}); requestAnimationFrame(tick); };
	requestAnimationFrame(tick);
})()`;
// The page's DOM with attributes in one order, without the attributes only resume reads.
const dom = (page: Page) =>
	page.evaluate(() => {
		const copy = document.querySelector('main')!.cloneNode(true) as Element;
		for (const element of [copy, ...copy.querySelectorAll('*')]) {
			// A select's choice is its live value, which the runtime writes as a property and the checks below read.
			const live = element.localName === 'select' || element.localName === 'option' ? ['value', 'selected'] : [];
			const attributes = [...element.attributes].filter(
				(attribute) => !['m:on', 'm:s', ...live].includes(attribute.name) || element.localName === 'option' && attribute.name === 'value',
			);
			while (element.attributes.length) element.removeAttribute(element.attributes[0]!.name);
			for (const attribute of attributes.sort((a, b) => a.name.localeCompare(b.name)))
				element.setAttribute(attribute.name, attribute.value);
		}
		copy.querySelector('[data-seen]')?.replaceChildren();
		return copy.outerHTML + (document.querySelector('select')?.value ?? '');
	});

// A frame shows the starting value when some spot is drawn as the starting render draws it and the saved one does not.
// A spot still arriving, or hidden until its text has, is not that.
function showsStart(frame: string, start: string, saved: string): boolean {
	const [shown, before, after] = [frame, start, saved].map((spots) => spots.split(' | '));
	return shown!.some((spot, index) => spot === before![index] && spot !== after![index]);
}

type Profile = { readonly name: string; readonly chunked: boolean; readonly cpu: number };
const profiles: ReadonlyArray<Profile> = [
	{ name: 'unthrottled', chunked: false, cpu: 1 },
	{ name: 'slow network, 4x slower CPU, the page arriving in pieces', chunked: true, cpu: 4 },
];

async function savedContext(browser: Browser, saved: string | undefined): Promise<BrowserContext> {
	const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
	if (saved !== undefined) {
		await context.addCookies([{ name: 'markless-mode', value: saved, url: proxy.origin }]);
		// Once: a value the visit saves later must survive the next page.
		await context.addInitScript(
			`try { if (localStorage.getItem('mode') === null) localStorage.setItem('mode', ${JSON.stringify(saved)}); } catch {}`,
		);
	}
	await context.addInitScript(sampler);
	return context;
}

// The page a per-visit render serves for this saved value: what every frame of the prerendered one must show.
// The same server renders it the same way each time, so each browser opens each of them once.
const references = new Map<string, ReturnType<typeof openReference>>();
function reference(browser: Browser, name: string, saved: string): ReturnType<typeof openReference> {
	const key = [browser.browserType().name(), name, saved].join(' ');
	if (!references.has(key)) references.set(key, openReference(browser, name, saved));
	return references.get(key)!;
}

async function openReference(browser: Browser, name: string, saved: string) {
	const context = await savedContext(browser, saved);
	try {
		const page = await context.newPage();
		await page.goto(`${proxy.origin}/visit/${name}`, { waitUntil: 'load' });
		return { shown: (await page.evaluate(probe)) as string, dom: await dom(page), head: await page.content() };
	} finally {
		await context.close();
	}
}

async function open(browser: Browser, name: string, saved: string | undefined, profile: Profile) {
	const context = await savedContext(browser, saved);
	const page = await context.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const fetched: string[] = [];
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.startsWith('/build/')) fetched.push(path);
	});
	const chromiumPage = browser.browserType().name() === 'chromium';
	if (chromiumPage && profile.cpu > 1)
		await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
	if (chromiumPage) await page.coverage.startJSCoverage({ resetOnNavigation: false });
	await page.goto(`${proxy.origin}/pre/${name}${profile.chunked ? '?chunked' : ''}`, { waitUntil: 'load' });
	await page.evaluate(
		// Then one more frame: a busy machine can take longer than that to draw the first.
		() =>
			new Promise((done) =>
				setTimeout(() => (globalThis.requestIdleCallback ?? setTimeout)(() => requestAnimationFrame(done)), 300),
			),
	);
	const ran = chromiumPage
		? (await page.coverage.stopJSCoverage())
				.filter(
					(entry) =>
						new URL(entry.url, proxy.origin).pathname.startsWith('/build/') &&
						entry.functions.some((fn) => fn.ranges[0]!.count > 0),
				)
				.map((entry) => new URL(entry.url).pathname)
		: [];
	const frames = (await page.evaluate(() => (window as unknown as { __frames: string[] }).__frames)).filter(
		(frame) => frame !== null && frame !== '',
	);
	return { context, page, errors, fetched: [...new Set(fetched)].sort(), ran, frames };
}

/** The first interaction finds the page as a render for the saved value leaves it. */
async function firstInteraction(browser: Browser, name: string, saved: string, { page, errors }: Awaited<ReturnType<typeof open>>) {
	const first = saved === 'day' ? 'night' : 'day';
	const [afterOne, afterTwo] = [await reference(browser, name, first), await reference(browser, name, first === 'day' ? 'night' : 'day')];
	const read = page.locator('[data-read]');
	if ((await read.count()) > 0) {
		// Every element stays the same object, and nothing but the output is written.
		await page.evaluate(() => {
			const scope = window as unknown as { __before: Element[]; __writes: string[] };
			scope.__before = [...document.querySelector('main')!.querySelectorAll('*')];
			scope.__writes = [];
			new MutationObserver((records) => {
				for (const record of records)
					if (!(record.target as Element).closest?.('[data-seen]') && !record.target.parentElement?.closest('[data-seen]'))
						scope.__writes.push(`${record.type} ${record.target.nodeName} ${record.attributeName ?? ''}`);
			}).observe(document.querySelector('main')!, { subtree: true, childList: true, attributes: true, characterData: true });
		});
		await read.click();
		await expect.poll(() => page.locator('[data-seen]').textContent()).toBe(saved);
		expect(
			await page.evaluate(() => {
				const scope = window as unknown as { __before: Element[]; __writes: string[] };
				return { replaced: scope.__before.filter((element) => !element.isConnected).length, writes: scope.__writes };
			}),
		).toEqual({ replaced: 0, writes: [] });
	}
	await page.locator('[data-toggle]').first().click();
	await expect.poll(() => dom(page)).toBe(afterOne.dom);
	await page.locator('[data-toggle]').first().click();
	await expect.poll(() => dom(page)).toBe(afterTwo.dom);
	expect(await page.evaluate(() => [localStorage.getItem('mode'), document.documentElement.getAttribute('data-mode')])).toEqual([
		first === 'day' ? 'night' : 'day',
		first === 'day' ? 'night' : 'day',
	]);
	expect(errors).toEqual([]);
	// Away and back: the page opens again on the value the visit saved last.
	await page.goto(`${proxy.origin}/pre/plain`, { waitUntil: 'load' });
	await page.evaluate(() => ((window as unknown as { __frames: string[] }).__frames.length = 0));
	await page.goto(`${proxy.origin}/pre/${name}`, { waitUntil: 'load' });
	await expect.poll(() => dom(page)).toBe(afterTwo.dom);
	const frames = (await page.evaluate(() => (window as unknown as { __frames: string[] }).__frames)).filter(Boolean);
	const startOf = await reference(browser, name, 'day');
	expect(frames.filter((frame) => showsStart(frame, startOf.shown, afterTwo.shown))).toEqual([]);
}

const covered = ['theme', 'values', 'branches', 'shared'] as const;

for (const browserType of [chromium, webkit])
	describe(`${browserType.name()}, production build`, () => {
		let browser: Browser;
		beforeAll(async () => {
			browser = await launchBrowser(browserType);
		});
		afterAll(async () => {
			await browser?.close();
		});

		// What each page fetched the first time it was opened; one opening serves every check below.
		const fetchedBy = new Map<string, readonly string[]>();
		for (const profile of profiles)
			test(`no frame shows the starting value and no bundled code runs on load${profile.chunked ? '' : ', and the first interaction finds the saved value'} (${profile.name})`, async () => {
				for (const name of covered)
					for (const saved of ['night', 'dusk']) {
						const want = await reference(browser, name, saved);
						const start = await reference(browser, name, 'day');
						const opened = await open(browser, name, saved, profile);
						try {
							const wrong = opened.frames.filter((frame) => showsStart(frame, start.shown, want.shown));
							expect({ name, saved, wrong: wrong.slice(0, 3) }).toEqual({ name, saved, wrong: [] });
							expect(opened.frames).toContain(want.shown);
							expect(await dom(opened.page)).toBe(want.dom);
							expect(await opened.page.evaluate(() => document.querySelector('select')?.value)).toBe(
								name === 'values' ? saved : undefined,
							);
							expect(
								await opened.page.evaluate(() => document.querySelector('[data-svg] circle')?.namespaceURI),
							).toBe(name === 'branches' && saved === 'night' ? 'http://www.w3.org/2000/svg' : undefined);
							expect(opened.ran).toEqual([]);
							expect(opened.errors).toEqual([]);
							if (profile.chunked) continue;
							fetchedBy.set(`${name} ${saved}`, opened.fetched);
							await firstInteraction(browser, name, saved, opened);
						} finally {
							await opened.context.close();
						}
					}
			}, 240_000);

		test('the page fetches the same modules whether or not a value is saved', async () => {
			for (const name of covered) {
				const fetched = async (saved?: string) => {
					const opened = await open(browser, name, saved, profiles[0]!);
					await opened.context.close();
					return opened.fetched;
				};
				expect(fetchedBy.get(`${name} night`) ?? (await fetched('night'))).toEqual(await fetched());
			}
		}, 120_000);

		test("a saved value that names one of Object's own members is left to the wake and still ends right", async () => {
			const opened = await open(browser, 'values', 'constructor', profiles[0]!);
			try {
				// `({ night: 'moon', day: 'sun' })[mode]` reads Object.prototype.constructor here, which no table holds.
				await expect.poll(() => opened.page.locator('button[data-spot]').textContent()).toMatch(/^function Object\(\)/);
				await expect.poll(() => opened.page.locator('p[data-spot]').getAttribute('title')).toBe('constructor');
				expect(opened.errors).toEqual([]);
			} finally {
				await opened.context.close();
			}
		}, 60_000);

		test('a menu and a tick box that show the saved value still show it after a reload', async () => {
			const { context, page, errors } = await open(browser, 'menu', 'night', profiles[0]!);
			try {
				const shown = () =>
					page.evaluate(() => [document.querySelector('select')!.value, document.querySelector('input')!.checked, localStorage.getItem('mode')]);
				expect(await shown()).toEqual(['night', true, 'night']);
				await page.reload({ waitUntil: 'load' });
				await page.evaluate(() => new Promise((done) => setTimeout(() => requestAnimationFrame(done), 100)));
				expect(await shown()).toEqual(['night', true, 'night']);
				await page.locator('[data-read]').click();
				await expect.poll(() => page.locator('[data-seen]').textContent()).toBe('night');
				expect(await shown()).toEqual(['night', true, 'night']);
				expect(errors).toEqual([]);
			} finally {
				await context.close();
			}
		}, 60_000);

		test('a list worked out from the value keeps its correction and never duplicates a row', async () => {
			const opened = await open(browser, 'list', 'night', profiles[0]!);
			const { page } = opened;
			try {
				const rows = () => page.locator('li').allTextContents();
				await expect.poll(rows).toEqual(['moon', 'stars']);
				await page.locator('[data-toggle]').click();
				await expect.poll(rows).toEqual(['sun']);
				await page.locator('[data-toggle]').click();
				await expect.poll(rows).toEqual(['moon', 'stars']);
				expect(opened.errors).toEqual([]);
			} finally {
				await opened.context.close();
			}
		}, 60_000);
	});

test('a page rendered per visit gets no head script: the cookie already rendered the saved value', async () => {
	const response = await fetch(`${app.origin}/visit/theme`, { headers: { cookie: 'markless-mode=night' } });
	const html = await response.text();
	expect(html).toContain('<i>moon</i>');
	expect(html).not.toContain('m-paint');
	expect(html).not.toContain('m:s=');
	const prerendered = await (await fetch(`${app.origin}/pre/theme`)).text();
	expect(prerendered).toContain('m-paint');
	expect(await (await fetch(`${app.origin}/pre/list`)).text()).not.toContain('m-paint');
	expect(await (await fetch(`${app.origin}/pre/plain`)).text()).not.toContain('tsrx.storage');
});

// Serves the app with a slow network: each response waits a round trip, then a prerendered page asked
// for with `?chunked` arrives in 1 KB pieces 150 ms apart, the way a slow connection hands HTML to the parser.
async function throttlingProxy(upstream: string) {
	const server: Server = createServer(async (request, response) => {
		const url = new URL(request.url!, 'http://proxy');
		const chunked = url.searchParams.has('chunked');
		url.searchParams.delete('chunked');
		const answer = await fetch(upstream + url.pathname + url.search, {
			headers: { cookie: request.headers.cookie ?? '', accept: request.headers.accept ?? '' },
			redirect: 'manual',
		});
		const body = Buffer.from(await answer.arrayBuffer());
		const headers: Record<string, string> = {};
		for (const [name, value] of answer.headers)
			if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(name)) headers[name] = value;
		if (chunked) await new Promise((done) => setTimeout(done, 150));
		response.writeHead(answer.status, headers);
		const piece = chunked && (answer.headers.get('content-type') ?? '').includes('text/html') ? 1024 : body.length || 1;
		for (let at = 0; at < body.length; at += piece) {
			response.write(body.subarray(at, at + piece));
			if (piece < body.length && at + piece < body.length) await new Promise((done) => setTimeout(done, 150));
		}
		response.end();
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	const address = server.address() as { port: number };
	return {
		origin: `http://127.0.0.1:${address.port}`,
		close: () => new Promise<void>((done) => server.close(() => done())),
	};
}
