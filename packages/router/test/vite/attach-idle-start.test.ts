import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An attach with no onVisible or onIdle starts once the page is idle on a production build: on a direct load, after an
// in-place navigation, and in an arm opened later; its cleanup runs when the navigation leaves its page.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let server: BuiltServer;
let browser: Browser;

const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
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
	'src/count.ts': `export function count(name: string): void {
	const counts = ((globalThis as { counts?: Record<string, number> }).counts ??= {});
	counts[name] = (counts[name] ?? 0) + 1;
}
`,
	'pages/index.tsrx': `import { state } from '@markless/core';
import { count } from '../src/count.ts';

export default function Home() @{
	let presses = state(0);
	let open = state(false);

	<main
		data-page="home"
		attach={() => {
			count('home start');
			return () => count('home cleanup');
		}}
	>
		<a data-to-other href="/other">other</a>
		<button data-press onClick={() => presses++}>{presses}</button>
		<button data-open onClick={() => (open = !open)}>open</button>
		@if (open) {
			<p
				data-arm
				attach={() => {
					count('arm start');
					return () => count('arm cleanup');
				}}
			>
				arm
			</p>
		}
	</main>
}
`,
	'pages/other.tsrx': `import { state } from '@markless/core';
import { count } from '../src/count.ts';

export default function Other() @{
	let presses = state(0);

	<main data-page="other">
		<a data-to-home href="/">home</a>
		<section attach={() => count('old start')} onIdle={() => {}}>
			<button data-old-press onClick={() => presses++}>{presses}</button>
		</section>
	</main>
}
`,
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-attach-idle-start-'));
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
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await server?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

const counts = (page: Page) =>
	page.evaluate(() => ({ ...(globalThis as { counts?: Record<string, number> }).counts }));

async function visit(path: string, run: (page: Page) => Promise<void>): Promise<void> {
	const context = await browser.newContext({ baseURL: server.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(path);
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

test('an attach with a handler inside its element starts once the page is idle, with no press', async () => {
	await visit('/', async (page) => {
		await expect.poll(() => counts(page)).toEqual({ 'home start': 1 });
		await page.locator('[data-press]').click();
		await expect.poll(() => page.locator('[data-press]').textContent()).toBe('1');
		expect(await counts(page)).toEqual({ 'home start': 1 });
	});
});

test('an in-place navigation runs the cleanup of the page it leaves and starts the attach of the page it reaches', async () => {
	await visit('/', async (page) => {
		await expect.poll(() => counts(page)).toEqual({ 'home start': 1 });
		await page.evaluate(() => ((globalThis as { stayed?: boolean }).stayed = true));
		await page.locator('[data-to-other]').click();
		await page.locator('[data-page="other"]').waitFor();
		await expect.poll(() => counts(page)).toEqual({ 'home start': 1, 'home cleanup': 1, 'old start': 1 });
		await page.locator('[data-to-home]').click();
		await page.locator('[data-page="home"]').waitFor();
		await expect
			.poll(() => counts(page))
			.toEqual({ 'home start': 2, 'home cleanup': 1, 'old start': 1 });
		expect(await page.evaluate(() => (globalThis as { stayed?: boolean }).stayed)).toBe(true);
	});
});

test('a page that still has the empty onIdle starts its attach once, as before', async () => {
	await visit('/other', async (page) => {
		await expect.poll(() => counts(page)).toEqual({ 'old start': 1 });
		await page.locator('[data-old-press]').click();
		await expect.poll(() => page.locator('[data-old-press]').textContent()).toBe('1');
		expect(await counts(page)).toEqual({ 'old start': 1 });
	});
});

test('an attach in an arm opened later starts when the arm opens and cleans up when it closes', async () => {
	await visit('/', async (page) => {
		await expect.poll(() => counts(page)).toEqual({ 'home start': 1 });
		await page.locator('[data-open]').click();
		await page.locator('[data-arm]').waitFor();
		await expect.poll(() => counts(page)).toEqual({ 'home start': 1, 'arm start': 1 });
		await page.locator('[data-open]').click();
		await expect.poll(() => page.locator('[data-arm]').count()).toBe(0);
		await expect
			.poll(() => counts(page))
			.toEqual({ 'home start': 1, 'arm start': 1, 'arm cleanup': 1 });
	});
});
