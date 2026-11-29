import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A shared() method that calls a client its definition file imports, called from another file.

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
	'lib/auth-client.ts': `export const authClient = {
	signIn(email: string) {
		return { name: email.split('@')[0]!.toUpperCase() };
	},
};
`,
	'components/account.tsrx': `import { shared, state } from '@markless/core';
import { authClient } from '../lib/auth-client.ts';

const GUEST = 'guest';

export const accountState = shared(() => {
	const user = state({ name: GUEST });
	return {
		...user,
		signIn(email: string) {
			user.name = authClient.signIn(email).name;
		},
		signOut() {
			user.name = GUEST;
		},
	};
});
`,
	'pages/index.tsrx': `import { accountState } from '../components/account.tsrx';

export default function Home() @{
	const account = accountState();
	<main>
		<p data-name>{account.name}</p>
		<button type="button" data-sign-in onClick={() => account.signIn('ada@example.com')}>in</button>
		<button type="button" data-sign-out onClick={() => account.signOut()}>out</button>
	</main>
}
`,
};

let root = '';
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-method-imports-'));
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

const shown = (page: Page) => page.evaluate(() => document.querySelector('[data-name]')?.textContent);

test('a method from another file calls the client its definition imports, and uses its constant', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(origin);
	expect(await shown(page)).toBe('guest');
	await page.click('[data-sign-in]');
	await expect.poll(() => shown(page)).toBe('ADA');
	await page.click('[data-sign-out]');
	await expect.poll(() => shown(page)).toBe('guest');
	expect(errors).toEqual([]);
	await page.close();
});
