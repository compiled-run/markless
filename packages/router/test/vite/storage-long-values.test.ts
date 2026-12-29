import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { storageCookieName } from '../../../serializer/src/storage/slot.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { holdBuildSlot } from '../support/build-slots.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// A saved value of any size comes back after a reload, and the storage cookies together never grow
// into request headers a server refuses.
// CI has no Firefox; it runs where one is installed.
const BROWSERS = [chromium, ...(existsSync(firefox.executablePath()) ? [firefox] : []), webkit];
const packagesRoot = resolve(import.meta.dirname, '../../..');
// The shortest header line a supported host accepts: nginx's and Heroku's 8 KB.
const HEADER_LINE = 8192;
const SESSION = 'x'.repeat(3500);
const drafts = [0, 1, 2, 3, 4, 5];

const setter = (key: string) =>
	`<button type="button" data-set-${key} onClick={(event) => (${key} = (event.currentTarget as HTMLElement).dataset.value ?? '')}>Set</button>`;

const notePage = `import { storage } from '@markless/core';

export default function Note() @{
	let note = storage('note', 'blank');
	let theme = storage('theme', 'light');

	<main class={theme}>
		${setter('note')}
		${setter('theme')}
		<p data-note>{note}</p>
		<p data-theme-text>{theme}</p>
	</main>
}
`;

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
	'pages/note.tsui': notePage,
	'pages/built.tsui': notePage,
	'pages/drafts.tsui': `import { storage } from '@markless/core';

export default function Drafts() @{
	${drafts.map((index) => `let d${index} = storage('d${index}', 'blank');`).join('\n\t')}

	<main>
		<a href="/note" data-to-note>Note</a>
		${drafts.map((index) => `${setter(`d${index}`)}\n\t\t<p data-d${index}>{d${index}}</p>`).join('\n\t\t')}
	</main>
}
`,
};

async function writeApp(): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-storage-long-'));
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	return root;
}

async function startBuild(root: string) {
	const releaseSlot = await holdBuildSlot();
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, nitro: { routeRules: { '/built': { prerender: true } } } });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
		await releaseSlot();
	}
	return startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}

const local = (page: Page, key: string) => page.evaluate((name) => localStorage.getItem(name), key);
const set = (page: Page, key: string, value: string) =>
	page.evaluate(
		([name, next]) => {
			const button = document.querySelector<HTMLElement>(`[data-set-${name}]`)!;
			button.dataset.value = next;
			button.click();
		},
		[key, value] as const,
	);
async function save(page: Page, key: string, value: string) {
	await set(page, key, value);
	await expect.poll(() => local(page, key)).toBe(value);
}
const shows = (page: Page, selector: string, value: string) =>
	expect.poll(() => page.locator(selector).textContent()).toBe(value);
const storageCookies = async (context: BrowserContext) =>
	Object.fromEntries(
		(await context.cookies())
			.filter((cookie) => cookie.name.startsWith(storageCookieName('')))
			.map((cookie) => [cookie.name, decodeURIComponent(cookie.value)]),
	);
const cookieLine = async (context: BrowserContext) =>
	`Cookie: ${(await context.cookies()).map((cookie) => `${cookie.name}=${cookie.value}`).join('; ')}\r\n`.length;

for (const mode of ['build', 'dev'] as const)
	describe(mode, () => {
		let root: string;
		let app: { readonly origin: string; close(): Promise<void> };

		beforeAll(async () => {
			root = await writeApp();
			app = mode === 'build' ? await startBuild(root) : await startFixtureDev(root);
		}, 600_000);
		afterAll(async () => {
			await app?.close();
			if (root) await rm(root, { recursive: true, force: true });
		}, 60_000);

		for (const type of BROWSERS)
			describe(type.name(), () => {
				let browser: Browser;

				beforeAll(async () => {
					browser = await launchBrowser(type);
					// The dev server compiles the page at its first visit and its press at the first press, which takes seconds.
					if (mode === 'dev')
						await visit(async (_context, page) => {
							await open(page, '/note');
							await set(page, 'note', 'first visit');
							await page.getByText('first visit').waitFor();
						});
				}, 60_000);
				afterAll(async () => {
					await browser?.close();
				});

				async function visit(run: (context: BrowserContext, page: Page) => Promise<void>) {
					const context = await browser.newContext({ baseURL: app.origin });
					try {
						await run(context, await context.newPage());
					} finally {
						await context.close();
					}
				}
				async function open(page: Page, path: string, answers: readonly number[] = [200]) {
					expect(answers).toContain((await page.goto(path))?.status());
					await page.waitForLoadState('networkidle');
				}

				test('a value that grows past a cookie comes back whole, and shrinks back into one', async () => {
					await visit(async (context, page) => {
						await open(page, '/note');
						await save(page, 'note', 'short');
						const long = 'é "quoted" '.repeat(900);
						await save(page, 'note', long);
						await open(page, '/note');
						await shows(page, 'p[data-note]', long);
						await save(page, 'note', `${long}more`);
						expect(await storageCookies(context)).not.toHaveProperty(storageCookieName('note'));
						await save(page, 'note', 'short again');
						expect(await storageCookies(context)).toMatchObject({ [storageCookieName('note')]: 'short again' });
						await page.goto('/note', { waitUntil: 'commit' });
						await shows(page, 'p[data-note]', 'short again');
					});
				});

				test('a visitor whose cookie was already older than the saved value sees the saved value', async () => {
					await visit(async (context, page) => {
						const long = 'line of text\n'.repeat(400);
						await open(page, '/note');
						await page.evaluate((value) => localStorage.setItem('note', value), long);
						await context.addCookies([{ name: storageCookieName('note'), value: 'old', url: app.origin }]);
						await open(page, '/note');
						await shows(page, 'p[data-note]', long);
						await save(page, 'theme', 'dark');
						expect(await local(page, 'note')).toBe(long);
						await expect.poll(async () => (await storageCookies(context))[storageCookieName('note')]).toBe(undefined);
					});
				});

				test('many long values never outgrow a request header, and the app keeps its own cookie', async () => {
					await visit(async (context, page) => {
						await context.addCookies([{ name: 'session', value: SESSION, url: app.origin, httpOnly: true }]);
						await open(page, '/drafts');
						for (const index of drafts) await save(page, `d${index}`, `${index}`.repeat(3400));
						expect(await cookieLine(context)).toBeLessThan(HEADER_LINE);
						expect((await context.cookies()).find((cookie) => cookie.name === 'session')?.value).toBe(SESSION);
						await open(page, '/drafts');
						for (const index of drafts) await shows(page, `p[data-d${index}]`, `${index}`.repeat(3400));
						await open(page, '/note');
						await save(page, 'theme', 'dark');
						expect(await storageCookies(context)).toMatchObject({ [storageCookieName('theme')]: 'dark' });
						expect(await cookieLine(context)).toBeLessThan(HEADER_LINE);
					});
				});

				test('opening a page cuts storage cookies that already grew too big', async () => {
					await visit(async (context, page) => {
						await open(page, '/drafts');
						for (const index of [0, 1, 2]) {
							await page.evaluate(
								([key, value]) => localStorage.setItem(key!, value!),
								[`d${index}`, `${index}`.repeat(3500)],
							);
							await context.addCookies([
								{ name: storageCookieName(`d${index}`), value: `${index}`.repeat(3500), url: app.origin },
							]);
						}
						await context.addCookies([{ name: 'markless-of-the-app', value: 'y'.repeat(500), url: app.origin }]);
						expect(await cookieLine(context)).toBeGreaterThan(HEADER_LINE);
						await open(page, '/note');
						expect(await cookieLine(context)).toBeLessThan(HEADER_LINE);
						expect((await context.cookies()).some((cookie) => cookie.name === 'markless-of-the-app')).toBe(true);
						await open(page, '/drafts');
						for (const index of [0, 1, 2]) await shows(page, `p[data-d${index}]`, `${index}`.repeat(3500));
					});
				});

				test('a second tab follows a long value and both keep it after a reload', async () => {
					await visit(async (context, first) => {
						const second = await context.newPage();
						await open(first, '/note');
						await open(second, '/note');
						await save(first, 'note', 'short');
						await shows(second, 'p[data-note]', 'short');
						const long = 'two tabs '.repeat(700);
						await save(first, 'note', long);
						await shows(second, 'p[data-note]', long);
						expect(await storageCookies(context)).not.toHaveProperty(storageCookieName('note'));
						for (const page of [first, second]) {
							await open(page, '/note');
							await shows(page, 'p[data-note]', long);
						}
					});
				});

				test('a link to a page shows a value its cookie could not carry, and an edit there keeps it', async () => {
					await visit(async (_context, page) => {
						const long = 'followed '.repeat(700);
						await open(page, '/note');
						await save(page, 'note', long);
						await open(page, '/drafts');
						await page.evaluate(() => Object.assign(window, { sameDocument: true }));
						await page.click('[data-to-note]');
						await shows(page, 'p[data-note]', long);
						expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
						await save(page, 'theme', 'dark');
						expect(await local(page, 'note')).toBe(long);
					});
				});

				test('a value localStorage refuses stays on screen, and one a cookie can carry is still saved', async () => {
					await visit(async (context, page) => {
						const warnings: string[] = [];
						page.on('console', (message) => {
							if (message.type() === 'warning' && message.text().includes('storage(')) warnings.push(message.text());
						});
						await open(page, '/note');
						await save(page, 'note', 'first');
						await page.evaluate(() => {
							Storage.prototype.setItem = () => {
								throw new DOMException('full', 'QuotaExceededError');
							};
						});
						await set(page, 'note', 'second');
						await shows(page, 'p[data-note]', 'second');
						const long = 'refused '.repeat(1000);
						await expect
							.poll(async () => (await storageCookies(context))[storageCookieName('note')])
							.toBe('second');
						await set(page, 'note', long);
						await shows(page, 'p[data-note]', long);
						if (mode === 'dev') await expect.poll(() => warnings.length).toBe(2);
						else expect(warnings).toEqual([]);
						await open(page, '/note');
						await shows(page, 'p[data-note]', 'second');
					});
				});

				if (mode === 'build')
					test('a page built ahead of time shows a long value in its first picture', async () => {
						await visit(async (context, page) => {
							const long = 'first picture '.repeat(500);
							await open(page, '/built');
							await save(page, 'note', long);
							await save(page, 'theme', 'dark');
							await context.addInitScript(() => {
								const seen: string[] = [];
								Object.assign(window, { __seen: seen });
								const look = () => {
									const text = document.querySelector('p[data-note]')?.textContent;
									if (text) seen.push(text.slice(0, 13));
									requestAnimationFrame(look);
								};
								requestAnimationFrame(look);
							});
							// The browser asks again for a page built ahead, and Firefox reports the server's "not changed".
							await open(page, '/built', [200, 304]);
							await shows(page, 'p[data-note]', long);
							const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
							expect(new Set(seen)).toEqual(new Set(['first picture']));
						});
					});
			});
	});
