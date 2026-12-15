import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// What one page's runtime keeps beside an element stays with that page, though the router keeps the element for the next one.

vi.setConfig({ testTimeout: 60_000 });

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
	'src/later.ts': `export async function later<T>(value: T): Promise<T> {
	await new Promise((done) => setTimeout(done, 10));
	return value;
}
`,
	'pages/leaving.tsrx': `import { state } from '@markless/core';

export default function Leaving() @{
	let items = state(['a1', 'a2']);

	<main data-page="leaving">
		<a data-to-plain href="/plain">plain</a>
		<button onClick={() => (items = items.slice(1))}>Drop</button>
		<ul>
			@for (const item of items; key item) {
				<li onBeforeRemove={(row) => row.ownerDocument.documentElement.setAttribute('data-left', row.textContent ?? '')}>{item}</li>
			}
		</ul>
	</main>
}
`,
	'pages/plain.tsrx': `import { state } from '@markless/core';

export default function Plain() @{
	let items = state(['b1', 'b2']);

	<main data-page="plain">
		<a data-to-leaving href="/leaving">leaving</a>
		<button onClick={() => (items = items.slice(1))}>Drop</button>
		<ul>
			@for (const item of items; key item) {
				<li>{item}</li>
			}
		</ul>
	</main>
}
`,
	'pages/arm-rows.tsrx': `import { computed, state } from '@markless/core';
import { later } from '../src/later.ts';

export default function ArmRows() @{
	let names = state(['r0']);
	const shown = computed(async () => await later(names));

	<main data-page="arm-rows">
		<a data-to-plain href="/plain">plain</a>
		<button onClick={() => (names = [...names, 'r' + names.length])}>Add row</button>
		@try {
			<ul data-arm-rows>
				@for (const name of shown; key name) {
					<li attach={(element) => element.setAttribute('data-attached', 'yes')}>{name}</li>
				}
			</ul>
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
};

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let server: BuiltServer;
let browser: Browser;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-page-state-nav-'));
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

async function inTab(run: (page: Page, errors: string[]) => Promise<void>) {
	const context = await browser.newContext({ baseURL: server.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await run(page, errors);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

const rows = (page: Page, selector: string) => page.locator(selector).allTextContents();
const attached = (page: Page) =>
	page
		.locator('[data-arm-rows] li')
		.evaluateAll((items) => items.map((item) => item.getAttribute('data-attached')));
const left = (page: Page) =>
	page.evaluate(() => document.documentElement.getAttribute('data-left'));

test('a list without onBeforeRemove does not run the handler of the list a page before it had in the same place', async () => {
	await inTab(async (page) => {
		await page.goto('/leaving');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Drop' }).click();
		await expect.poll(() => left(page)).toBe('a1');
		await page.evaluate(() => document.documentElement.removeAttribute('data-left'));
		await page.locator('[data-to-plain]').click();
		await page.locator('main[data-page="plain"]').waitFor();
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Drop' }).click();
		await expect.poll(() => rows(page, 'ul li')).toEqual(['b2']);
		expect(await left(page)).toBeNull();
	});
});

test('rows in an async arm run attach, on arrival and on a page reached a second time', async () => {
	await inTab(async (page) => {
		await page.goto('/arm-rows');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Add row' }).click();
		await expect.poll(() => rows(page, '[data-arm-rows] li')).toEqual(['r0', 'r1']);
		await expect.poll(() => attached(page)).toEqual(['yes', 'yes']);
		await page.locator('[data-to-plain]').click();
		await page.locator('main[data-page="plain"]').waitFor();
		await page.locator('[data-to-leaving]').waitFor();
		await page.goBack();
		await page.locator('main[data-page="arm-rows"]').waitFor();
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Add row' }).click();
		await expect.poll(() => rows(page, '[data-arm-rows] li')).toEqual(['r0', 'r1']);
		await expect.poll(() => attached(page)).toEqual(['yes', 'yes']);
	});
});
