import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An async computed() inside shared() that calls a helper its definition file imports, read in a page's @try.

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
	'lib/load-account.ts': `export async function loadAccountName(): Promise<string> {
	return 'Ada';
}
`,
	'components/account.tsrx': `import { computed, shared } from '@markless/core';
import { loadAccountName } from '../lib/load-account.ts';

export const accountState = shared(() => {
	const name = computed(async () => loadAccountName());
	return { name };
});
`,
	'pages/index.tsrx': `import { accountState } from '../components/account.tsrx';

export default function Home() @{
	const account = accountState();
	<main>
		@try {
			<p data-name>{account.name}</p>
		} @pending {
			<p data-name>loading</p>
		} @catch (error) {
			<p data-error>{String(error)}</p>
		}
	</main>
}
`,
	'pages/fallback.tsrx': `import { accountState } from '../components/account.tsrx';

export default function Fallback() @{
	const account = accountState();
	<main>
		@try {
			<p data-name>{account.name || 'Sign in'}</p>
		} @pending {
			<p data-name>loading</p>
		} @catch (error) {
			<p data-error>{String(error)}</p>
		}
	</main>
}
`,
};

let root = '';
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-async-computed-'));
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

for (const path of ['/', '/fallback']) {
	test(`${path}: the server renders the name the imported helper loads`, async () => {
		const response = await fetch(origin + path);
		expect(response.status).toBe(200);
		const html = await response.text();
		expect(html).not.toContain('data-error');
		expect(html).toMatch(/data-name[^>]*>Ada</);
	});

	test(`${path}: the page keeps showing the name once it is running`, async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.goto(origin + path);
		await expect.poll(() => page.textContent('[data-name]')).toBe('Ada');
		expect(await page.$('[data-error]')).toBe(null);
		expect(errors).toEqual([]);
		await page.close();
	});
}
