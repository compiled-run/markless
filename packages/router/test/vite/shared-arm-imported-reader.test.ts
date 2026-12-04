import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A component from another file, first shown by an @if, reads the live shared() value; so does a row whose text names the value.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const files = {
	'document.tsrx': `import type { Children } from '@markless/core';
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
	'components/account.tsrx': `import { computed, shared, state } from '@markless/core';

export const accountState = shared(() => {
	const user = state({ name: '' });
	const signedIn = computed(() => user.name !== '');
	return {
		...user,
		signedIn,
		signIn(name: string) {
			user.name = name;
		},
		signOut() {
			user.name = '';
		},
	};
});
`,
	'components/avatar.tsrx': `import { accountState } from './account.tsrx';

export function Avatar() @{
	const account = accountState();
	<span data-avatar>{account.name}{account.signedIn ? '!' : '?'}</span>
}
`,
	'components/header.tsrx': `import { Link } from '@markless/router';
import { accountState } from './account.tsrx';
import { Avatar } from './avatar.tsrx';

export function Header() @{
	const account = accountState();
	<header>
		@if (account.signedIn) {
			<>
				<Avatar />
				<button type="button" data-sign-out onClick={() => account.signOut()}>out</button>
			</>
		} @else {
			<button type="button" data-sign-in onClick={() => account.signIn('ada')}>in</button>
		}
		<Link href="/other" data-other>other</Link>
		<Link href="/" data-home>home</Link>
	</header>
}
`,
	'components/list.tsrx': `import { shared, state } from '@markless/core';

export const listState = shared(() => {
	const list = state({ items: [] as string[] });
	return list;
});
`,
	'components/late.tsrx': `import { listState } from './list.tsrx';

export function Late() @{
	const list = listState();
	<div data-late>
		<button type="button" data-pick onClick={() => list.items.push('one')}>pick</button>
		<ul>
			@for (const item of list.items; index i; key i) {
				<li data-got>got {item}</li>
			} @empty {
				<li>none yet</li>
			}
		</ul>
	</div>
}
`,
	'components/basket.tsrx': `import { shared, state } from '@markless/core';

export const basket = shared(() => {
	const chosen = state({ inks: [] as string[] });
	return chosen;
});
`,
	'pages/inks.tsrx': `import { basket } from '../components/basket.tsrx';

const inks = ['red', 'blue'];

export default function Inks() @{
	<ul>
		@for (const ink of inks; key ink) {
			<li data-ink={ink}>
				<span data-label>{basket.inks.includes(ink) ? 'In basket' : 'Not in basket'}</span>
				<button type="button" data-add onClick={() => (basket.inks = [...basket.inks, ink])}>add</button>
			</li>
		}
	</ul>
}
`,
	'pages/late.tsrx': `import { state } from '@markless/core';
import { Late } from '../components/late.tsrx';

export default function LatePage() @{
	let on = state(false);
	<section>
		<button type="button" data-show onClick={() => (on = !on)}>show</button>
		@if (on) {
			<Late />
		}
	</section>
}
`,
	'pages/index.tsrx': `import { Header } from '../components/header.tsrx';

export default function Home() @{
	<main><Header /><p data-page>home</p></main>
}
`,
	'pages/other.tsrx': `import { Header } from '../components/header.tsrx';

export default function Other() @{
	<main><Header /><p data-page>other</p></main>
}
`,
};

let root = '';
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-arm-reader-'));
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	close = () => server.close();
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await close?.();
	if (root) await rm(root, { recursive: true, force: true });
});

const avatar = (page: Page) =>
	page.evaluate(() => document.querySelector('[data-avatar]')?.textContent ?? null);

async function open() {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(origin);
	return { page, errors };
}

test('signing in shows the avatar with the live name', async () => {
	const { page, errors } = await open();
	expect(await avatar(page)).toBe(null);
	await page.click('[data-sign-in]');
	await expect.poll(() => avatar(page)).toBe('ada!');
	expect(errors).toEqual([]);
	await page.close();
});

test('signing out and in again shows the avatar with the live name', async () => {
	const { page, errors } = await open();
	await page.click('[data-sign-in]');
	await expect.poll(() => avatar(page)).toBe('ada!');
	await page.click('[data-sign-out]');
	await expect.poll(() => avatar(page)).toBe(null);
	await page.click('[data-sign-in]');
	await expect.poll(() => avatar(page)).toBe('ada!');
	expect(errors).toEqual([]);
	await page.close();
});

test('the next page shows the avatar with the live name', async () => {
	const { page, errors } = await open();
	await page.click('[data-sign-in]');
	await expect.poll(() => avatar(page)).toBe('ada!');
	await page.click('[data-other]');
	await expect.poll(() => page.textContent('[data-page]')).toBe('other');
	await expect.poll(() => avatar(page)).toBe('ada!');
	expect(errors).toEqual([]);
	await page.close();
});

test("a component an @if shows writes the shared value on its first press", async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(`${origin}/late`);
	await page.click('[data-show]');
	await page.waitForSelector('[data-pick]');
	await page.click('[data-pick]');
	await expect.poll(() => page.textContent('[data-late] ul')).toBe('got one');
	expect(errors).toEqual([]);
	await page.close();
});

test('a row whose text names the shared() value follows writes to it', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(`${origin}/inks`);
	const labels = () => page.locator('[data-label]').allTextContents();
	expect(await labels()).toEqual(['Not in basket', 'Not in basket']);
	await page.click('li[data-ink="blue"] [data-add]');
	await expect.poll(labels).toEqual(['Not in basket', 'In basket']);
	await page.click('li[data-ink="red"] [data-add]');
	await expect.poll(labels).toEqual(['In basket', 'In basket']);
	expect(errors).toEqual([]);
	await page.close();
});
