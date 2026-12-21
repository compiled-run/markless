import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A behaviour made by a factory and held in a module const of the page's own file starts and updates after resume.
const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
let browser: Browser;
let app: BuiltServer;

const files: Record<string, string> = {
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
	'lib/behave.ts': `export const listOf = <A, B>(html: (a: A, b: B) => string) => (a: A, b: B) => (el: HTMLElement) => {
	el.innerHTML = html(a, b);
	return {
		update(nextA: A, nextB: B) {
			el.innerHTML = html(nextA, nextB);
		},
	};
};

export const tag = (name: string) => (el: HTMLElement) => {
	el.dataset.tag = name;
};
`,
	'pages/module-factory.tsrx': `import { state } from '@markless/core';
import { listOf, tag } from '../lib/behave.ts';

const drawNames = listOf((names: string[], extra: string) =>
	names.map((name) => \`<li>\${name}</li>\`).join('') + (extra ? \`<li>\${extra}</li>\` : ''),
);
const tagged = tag('ready');
const mark = (el: HTMLElement) => {
	el.dataset.from = location.pathname;
};

export default function ModuleFactory() @{
	let names = state(['ada']);
	let extra = state('');

	<main attach={tagged}>
		<p attach={mark}>marked</p>
		<ul attach={drawNames(names, extra)}></ul>
		<button onClick={() => (names = [...names, 'grace'])}>Add</button>
		<button onClick={() => (extra = 'more')}>More</button>
	</main>
}
`,
};

beforeAll(async () => {
	browser = await launchBrowser(chromium);
	const root = await mkdtemp(join(tmpdir(), 'markless-module-factory-'));
	roots.push(root);
	const all: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		...files,
	};
	for (const [path, source] of Object.entries(all)) {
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
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close();
	await browser?.close();
	for (const root of roots) await rm(root, { recursive: true, force: true });
}, 60_000);

async function visit(path: string, run: (page: Page) => Promise<void>) {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const response = await page.goto(path);
		expect(response?.status()).toBe(200);
		await page.waitForLoadState('networkidle');
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

test('a behaviour held in a module const of the page draws, updates and leaves the handlers running', async () => {
	await visit('/module-factory', async (page) => {
		await expect.poll(() => page.locator('main').getAttribute('data-tag')).toBe('ready');
		await expect.poll(() => page.locator('p').getAttribute('data-from')).toBe('/module-factory');
		await expect.poll(() => page.locator('li').allTextContents()).toEqual(['ada']);
		await page.getByRole('button', { name: 'Add' }).click();
		await expect.poll(() => page.locator('li').allTextContents()).toEqual(['ada', 'grace']);
		await page.getByRole('button', { name: 'More' }).click();
		await expect.poll(() => page.locator('li').allTextContents()).toEqual(['ada', 'grace', 'more']);
	});
});
