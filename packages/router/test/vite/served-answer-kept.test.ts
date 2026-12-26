import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A page reached by a link arrives as a fragment carrying the server's answer for each async value. The browser derives
// the sync computed the answer was keyed on for the first time there, and that first derive does not fetch the answer again.

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let browser: Browser;
let app: BuiltServer;

const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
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
	'api/items.get.ts': `export default function items({ url }: { readonly url: URL }) {
	const state = url.searchParams.get('state') ?? 'any';
	return Response.json({ items: [state + ' one', state + ' two'] });
}
`,
	'lib/load.ts': `export async function loadItems(query: string, signal: AbortSignal): Promise<{ readonly items: string[] }> {
	if (import.meta.env.SSR) {
		const state = new URLSearchParams(query).get('state') ?? 'any';
		return { items: [state + ' one', state + ' two'] };
	}
	const response = await fetch('/api/items?' + query, { signal });
	return await response.json();
}
`,
	'pages/list.tsui': `import { computed, state } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import { loadItems } from '../lib/load.ts';

export default function List({ url }: PageProps) @{
	const listAddress = computed(() => {
		const query = new URLSearchParams(url.search);
		query.delete('open');
		return query.toString();
	});
	const list = computed(async ({ signal }) => loadItems(listAddress, signal));
	const opened = computed(() => url.searchParams.get('open') ?? 'none');
	let presses = state(0);

	<main>
		<Link href="/list?open=1" data-open>Open one</Link>
		<Link href="/list" data-close>Close</Link>
		<p data-opened>{opened}</p>
		<button type="button" data-press onClick={() => (presses = presses + 1)}>Pressed {presses}</button>
		@if (presses > 0) {
			<p data-pressed>Pressed</p>
		}
		@try {
			<ul>
				@for (const item of list.items; key item) {
					<li>{item}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`,
	'pages/index.tsui': `import { Link } from '@markless/router';

export default function Home() @{
	<nav>
		<Link href="/list" data-list>List</Link>
	</nav>
}
`,
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-served-answer-kept-'));
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		join(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	browser = await launchBrowser(chromium);
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

test('a list served in a fragment is not fetched again when the page wakes, nor when only the open key moves', async () => {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const asked: string[] = [];
		page.on('request', (request) => {
			const url = new URL(request.url());
			if (url.pathname === '/api/items') asked.push(url.search);
		});
		await page.goto('/');
		await page.waitForLoadState('networkidle');

		await page.click('[data-list]');
		await page.waitForURL('**/list');
		await expect.poll(() => page.locator('li').allTextContents()).toEqual(['any one', 'any two']);
		await page.click('[data-press]');
		await expect.poll(() => page.locator('[data-press]').textContent()).toBe('Pressed 1');
		await page.click('[data-open]');
		await expect.poll(() => page.locator('[data-opened]').textContent()).toBe('1');
		await page.click('[data-press]');
		await page.click('[data-close]');
		await expect.poll(() => page.locator('[data-opened]').textContent()).toBe('none');
		await page.waitForLoadState('networkidle');

		expect(asked).toEqual([]);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
});

test('a list served with the page is not fetched again when the page wakes', async () => {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const asked: string[] = [];
		page.on('request', (request) => {
			const url = new URL(request.url());
			if (url.pathname === '/api/items') asked.push(url.search);
		});
		await page.goto('/list?state=done');
		await page.waitForLoadState('networkidle');
		await page.click('[data-press]');
		await expect.poll(() => page.locator('[data-press]').textContent()).toBe('Pressed 1');
		await page.waitForLoadState('networkidle');
		expect(asked).toEqual([]);
		expect(await page.locator('li').allTextContents()).toEqual(['done one', 'done two']);
	} finally {
		await context.close();
	}
});
