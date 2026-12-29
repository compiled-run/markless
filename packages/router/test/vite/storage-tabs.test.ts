import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { STORAGE_SLOT_SYMBOL_KEY, storageCookieName } from '../../../serializer/src/storage/slot.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BYTE_ATTRIBUTION } from '../../../bundler/src/build/chunking.ts';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { holdBuildSlot } from '../support/build-slots.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Open tabs of one browser keep a storage() value in step: every spot that depends on it follows,
// hidden tabs wait until shown, and a focused text field is never overwritten.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let app: BuiltServer;
let releaseSlot: (() => Promise<void>) | undefined;

const setter = (cell: string) =>
	`<button type="button" data-set onClick={(event) => (${cell} = (event.currentTarget as HTMLElement).dataset.value ?? '')}>Set</button>`;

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
	'src/badge.tsui': `export default function Badge({ mood }: { readonly mood: string }) @{
	<b data-badge>{mood}</b>
}
`,
	'src/corner.tsui': `import { storage } from '@markless/core';

export default function Corner() @{
	let mood = storage('mood', 'calm');
	<aside data-corner>{mood}</aside>
}
`,
	'pages/mood.tsui': `import { computed, storage } from '@markless/core';
import Badge from '../src/badge.tsui';
import Corner from '../src/corner.tsui';

export default function Mood() @{
	let mood = storage('mood', 'calm');
	const loud = computed(() => mood.toUpperCase());

	<main data-mood={mood}>
		${setter('mood')}
		<p data-text>{mood}</p>
		<p data-loud>{loud}</p>
		@if (mood === 'calm') {
			<em data-calm>Calm</em>
		} @else {
			<strong data-other>Not calm</strong>
		}
		<Badge mood={mood} />
		<Corner />
	</main>
}
`,
	'pages/note.tsui': `import { storage } from '@markless/core';

export default function Note() @{
	let note = storage('note', 'blank');

	<main>
		${setter('note')}
		<input data-field value={note} onInput={(event) => (note = (event.currentTarget as HTMLInputElement).value)} />
		<p data-text>{note}</p>
	</main>
}
`,
	'pages/none.tsui': `import { state } from '@markless/core';

export default function None() @{
	let count = state(0);

	<main>
		<button type="button" data-set onClick={() => (count += 1)}>Add</button>
		<p data-text>{count}</p>
	</main>
}
`,
	'src/counter.tsui': `import { state } from '@markless/core';

export default function Counter() @{
	let count = state(0);

	<section>
		<button type="button" data-set onClick={() => (count += 1)}>Add</button>
		<p data-text>{count}</p>
	</section>
}
`,
	'pages/plain.mdx': `import Counter from '../src/counter.tsui';

# Plain

<Counter />
`,
	'src/lamp.tsui': `import { storage } from '@markless/core';

export default function Lamp() @{
	let lamp = storage('lamp', 'off');

	<section>
		${setter('lamp')}
		<p data-text>{lamp}</p>
	</section>
}
`,
	'src/room.tsui': `import Lamp from './lamp.tsui';

export default function Room() @{
	<div><Lamp /></div>
}
`,
	'pages/room.mdx': `import Room from '../src/room.tsui';

# Room

<Room />
`,
};

beforeAll(async () => {
	// Five WebKit tabs live in the shared browser, charged to no file, so no build may run beside them.
	releaseSlot = await holdBuildSlot();
	root = await mkdtemp(join(tmpdir(), 'markless-storage-tabs-'));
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
				routeRules: Object.fromEntries(
					['/mood', '/note', '/none', '/plain', '/room'].map((path) => [path, { prerender: true }]),
				),
			},
		});
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 600_000);

afterAll(async () => {
	await app?.close();
	if (root) await rm(root, { recursive: true, force: true });
	await releaseSlot?.();
}, 60_000);

// Counts storage events per key, lets a test hide the tab, and records every module the tab fetches.
function probe() {
	const seen: Record<string, number> = {};
	let hidden = false;
	Object.assign(window, {
		__seen: seen,
		__hide(value: boolean) {
			hidden = value;
			document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
		},
	});
	Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => hidden });
	Object.defineProperty(Document.prototype, 'visibilityState', {
		configurable: true,
		get: () => (hidden ? 'hidden' : 'visible'),
	});
	addEventListener('storage', (event) => {
		seen[event.key ?? ''] = (seen[event.key ?? ''] ?? 0) + 1;
	}, true);
}

type Tab = { readonly page: Page; readonly modules: string[]; readonly errors: string[] };

async function openTabs(context: BrowserContext, path: string, count: number): Promise<Tab[]> {
	const tabs: Tab[] = [];
	for (let index = 0; index < count; index++) {
		const page = await context.newPage();
		const tab: Tab = { page, modules: [], errors: [] };
		page.on('pageerror', (error) => tab.errors.push(error.message));
		page.on('request', (request) => {
			if (new URL(request.url()).pathname.endsWith('.js')) tab.modules.push(request.url());
		});
		await page.goto(path);
		await page.waitForLoadState('networkidle');
		tabs.push(tab);
	}
	return tabs;
}

const text = (tab: Tab, selector = '[data-text]') => tab.page.locator(selector).textContent();
const started = (tab: Tab) =>
	tab.page.evaluate(
		() =>
			(document.querySelector('[data-async-container]') as { __asyncResumeRuntimeStarted?: boolean } | null)
				?.__asyncResumeRuntimeStarted === true,
	);
const set = (tab: Tab, value: string) =>
	tab.page.evaluate((next) => {
		const button = document.querySelector<HTMLElement>('[data-set]')!;
		button.dataset.value = next;
		button.click();
	}, value);
// Sets the value and waits until this tab has saved it: a dormant tab saves only once its runtime has started.
async function write(tab: Tab, key: string, value: string) {
	await set(tab, value);
	await expect.poll(() => tab.page.evaluate((name) => localStorage.getItem(name), key)).toBe(value);
}
const seen = (tab: Tab, key: string) =>
	tab.page.evaluate((name) => (window as unknown as { __seen: Record<string, number> }).__seen[name] ?? 0, key);
const saved = (tab: Tab, key: string) =>
	tab.page.evaluate(
		([name, cookie]) => ({
			local: localStorage.getItem(name!),
			cookie: decodeURIComponent(
				document.cookie
					.split('; ')
					.find((part) => part.startsWith(`${cookie}=`))
					?.slice(cookie!.length + 1) ?? '',
			),
		}),
		[key, storageCookieName(key)],
	);
// Storage events reach a tab in the order the writes were applied, so once a later write is seen every earlier one was handled.
async function drained(from: Tab, to: ReadonlyArray<Tab>) {
	const mark = `${Math.random()}`;
	await from.page.evaluate((value) => localStorage.setItem('drain', value), mark);
	for (const tab of to) await expect.poll(() => seen(tab, 'drain')).toBeGreaterThan(0);
	await Promise.all(to.map((tab) => tab.page.evaluate(() => new Promise((done) => setTimeout(done, 0)))));
}

for (const [name, type] of [
	['chromium', chromium],
	['webkit', webkit],
] as const)
	describe(name, () => {
		let browser: Browser;
		let context: BrowserContext;

		beforeAll(async () => {
			browser = await launchBrowser(type);
		}, 60_000);
		afterAll(async () => {
			await browser?.close();
		});

		async function withContext(run: () => Promise<void>, init: () => void = probe) {
			context = await browser.newContext({ baseURL: app.origin });
			await context.addInitScript(init);
			try {
				await run();
			} finally {
				await context.close();
			}
		}

		test('a write in one tab shows in every spot of another visible tab that depends on it', async () => {
			await withContext(async () => {
				const [a, b] = await openTabs(context, '/mood', 2);
				await set(a!, 'sunny');
				await expect.poll(() => text(b!)).toBe('sunny');
				await expect.poll(() => text(b!, '[data-loud]')).toBe('SUNNY');
				await expect.poll(() => b!.page.locator('[data-other]').count()).toBe(1);
				expect(await b!.page.locator('[data-calm]').count()).toBe(0);
				expect(await text(b!, '[data-badge]')).toBe('sunny');
				expect(await text(b!, '[data-corner]')).toBe('sunny');
				expect(await b!.page.locator('main').getAttribute('data-mood')).toBe('sunny');
				expect(await b!.page.evaluate(() => document.documentElement.getAttribute('data-mood'))).toBe('sunny');
				expect(await saved(b!, 'mood')).toEqual({ local: 'sunny', cookie: 'sunny' });
				// Until a per-spot update plan lands, the visible dormant tab shows the value by starting its runtime.
				expect(await started(b!)).toBe(true);
				expect([...a!.errors, ...b!.errors]).toEqual([]);
			});
		});

		test('the writing tab does not react to its own write, and tabs do not answer each other', async () => {
			await withContext(async () => {
				const [a, b] = await openTabs(context, '/mood', 2);
				for (const value of ['one', 'two', 'three']) await write(a!, 'mood', value);
				await expect.poll(() => text(b!)).toBe('three');
				await drained(b!, [a!]);
				await drained(a!, [b!]);
				expect(await seen(a!, 'mood')).toBe(0);
				// WebKit may hand a tab several quick writes as one event.
				expect(await seen(b!, 'mood')).toBeGreaterThanOrEqual(1);
				expect(await seen(b!, 'mood')).toBeLessThanOrEqual(3);
				expect(await text(a!)).toBe('three');
			});
		});

		test('a tab that took a value from another tab still saves its own write back to that value', async () => {
			await withContext(async () => {
				const [a, b] = await openTabs(context, '/mood', 2);
				await write(a!, 'mood', 'light');
				await expect.poll(() => text(b!)).toBe('light');
				await write(b!, 'mood', 'dark');
				await write(b!, 'mood', 'light');
				await expect.poll(() => text(a!)).toBe('light');
				expect(await saved(b!, 'mood')).toEqual({ local: 'light', cookie: 'light' });
			});
		});

		test('a hidden tab runs nothing when a change arrives, and shows it once visible', async () => {
			await withContext(async () => {
				const [a, b] = await openTabs(context, '/mood', 2);
				await b!.page.evaluate(() => (window as unknown as { __hide(value: boolean): void }).__hide(true));
				const before = b!.modules.length;
				await write(a!, 'mood', 'stormy');
				await drained(a!, [b!]);
				expect(await seen(b!, 'mood')).toBe(1);
				expect(b!.modules.length).toBe(before);
				expect(await started(b!)).toBe(false);
				expect(await text(b!)).toBe('calm');
				await b!.page.evaluate(() => (window as unknown as { __hide(value: boolean): void }).__hide(false));
				await expect.poll(() => text(b!)).toBe('stormy');
				await expect.poll(() => text(b!, '[data-corner]')).toBe('stormy');
			});
		});

		test('a hidden tab whose runtime already runs catches up once visible', async () => {
			await withContext(async () => {
				const [a, b] = await openTabs(context, '/mood', 2);
				await set(b!, 'warm');
				await expect.poll(() => text(a!)).toBe('warm');
				await b!.page.evaluate(() => (window as unknown as { __hide(value: boolean): void }).__hide(true));
				await write(a!, 'mood', 'cold');
				await drained(a!, [b!]);
				expect(await text(b!)).toBe('warm');
				await b!.page.evaluate(() => (window as unknown as { __hide(value: boolean): void }).__hide(false));
				await expect.poll(() => text(b!)).toBe('cold');
			});
		});

		for (const count of [2, 5])
			test(`${count} tabs writing over each other end with one value everywhere`, async () => {
				await withContext(async () => {
					const tabs = await openTabs(context, '/mood', count);
					const rounds = count === 2 ? 150 : 60;
					await Promise.all(
						tabs.map((tab, index) =>
							tab.page.evaluate(
								async ({ index, rounds }) => {
									const button = document.querySelector<HTMLElement>('[data-set]')!;
									for (let round = 0; round < rounds; round++) {
										button.dataset.value = `tab${index}-${round}`;
										button.click();
										if (round % 3 === index % 3) await new Promise((done) => setTimeout(done, 0));
									}
								},
								{ index, rounds },
							),
						),
					);
					await expect
						.poll(async () => {
							const values = await Promise.all(tabs.map((tab) => text(tab)));
							const stored = await Promise.all(tabs.map((tab) => saved(tab, 'mood')));
							return new Set([...values, ...stored.flatMap((entry) => [entry.local, entry.cookie])]).size;
						}, { timeout: 15_000 })
						.toBe(1);
					expect(tabs.flatMap((tab) => tab.errors)).toEqual([]);
				});
			}, 60_000);

		test('a change waits while the user types in a focused field, then applies when focus leaves it', async () => {
			await withContext(async () => {
				const [a, b] = await openTabs(context, '/note', 2);
				await b!.page.bringToFront();
				await b!.page.locator('[data-field]').fill('bee');
				await expect.poll(() => text(a!)).toBe('bee');
				await b!.page.locator('[data-field]').focus();
				await write(a!, 'note', 'from-a');
				await drained(a!, [b!]);
				expect(await b!.page.locator('[data-field]').inputValue()).toBe('bee');
				expect(await text(b!)).toBe('bee');
				await b!.page.locator('[data-field]').blur();
				await expect.poll(() => text(b!)).toBe('from-a');
				expect(await b!.page.locator('[data-field]').inputValue()).toBe('from-a');

				// What the user types after the other tab's write is the newest saved value.
				await b!.page.locator('[data-field]').focus();
				await write(a!, 'note', 'again-a');
				await drained(a!, [b!]);
				await b!.page.locator('[data-field]').pressSequentially('!');
				await b!.page.locator('[data-field]').blur();
				await expect.poll(() => text(a!)).toBe('from-a!');
				expect(await text(b!)).toBe('from-a!');
			});
		});

		test('without localStorage nothing throws and a write still saves to the cookie', async () => {
			await withContext(
				async () => {
					const [a] = await openTabs(context, '/mood', 1);
					await set(a!, 'quiet');
					await expect.poll(() => text(a!)).toBe('quiet');
					const cookie = await a!.page.evaluate(() => document.cookie);
					expect(cookie).toContain(`${storageCookieName('mood')}=quiet`);
					expect(a!.errors).toEqual([]);
				},
				() => {
					Object.defineProperty(window, 'localStorage', {
						configurable: true,
						get() {
							throw new DOMException('The operation is insecure.', 'SecurityError');
						},
					});
				},
			);
		});
	});

test.each(['/none', '/plain'])('%s, a page without storage(), fetches no storage code and keeps no saved-value slot', async (path) => {
	const attribution = JSON.parse(
		await readFile(
			marklessBuildManifestPath(join(root, '.output/public'), MARKLESS_BYTE_ATTRIBUTION),
			'utf8',
		),
	) as { readonly chunks: Record<string, { readonly modules: ReadonlyArray<readonly [string, string, number]> }> };
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext({ baseURL: app.origin });
		const [tab] = await openTabs(context, path, 1);
		await set(tab!, '');
		await expect.poll(() => text(tab!)).toBe('1');
		const fetched = tab!.modules.map((url) => new URL(url).pathname.split('/').pop()!);
		expect(fetched.length).toBeGreaterThan(0);
		const modules = fetched.flatMap((file) => attribution.chunks[file]?.modules.map(([, id]) => id) ?? []);
		expect(modules.length).toBeGreaterThan(0);
		// The cookie-name helper sits in a file MDX pages share; the storage runtime does not.
		const storage = ['web/fns/storage-plane', 'web/fns/storage-cookie-limit', ...(path === '/none' ? ['serializer/storage/slot'] : [])];
		expect(modules.filter((id) => storage.includes(id))).toEqual([]);
		expect(
			await tab!.page.evaluate((key) => (globalThis as Record<symbol, unknown>)[Symbol.for(key)] === undefined, STORAGE_SLOT_SYMBOL_KEY),
		).toBe(true);
	} finally {
		await browser.close();
	}
});

test('an .mdx page saves and shows a storage() value that only a child of its component has', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext({ baseURL: app.origin });
		const [tab, other] = await openTabs(context, '/room', 2);
		await write(tab!, 'lamp', 'on');
		await expect.poll(() => text(tab!)).toBe('on');
		await tab!.page.reload();
		await expect.poll(() => text(tab!)).toBe('on');
		await write(other!, 'lamp', 'dim');
		await expect.poll(() => text(tab!)).toBe('dim');
		expect([...tab!.errors, ...other!.errors]).toEqual([]);
	} finally {
		await browser.close();
	}
});
