import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page, type Route } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An async shared() method that awaits a fetch, called from its own file and from another.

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
	'components/account.tsrx': `import { shared, state } from '@markless/core';

export const accountState = shared(() => {
	const user = state({ name: '', status: 'out' });
	return {
		...user,
		async signIn(name: string) {
			user.status = 'loading';
			const response = await fetch('/api/login?name=' + name);
			user.name = await response.text();
			user.status = 'in';
		},
	};
});

export function SignInHere() @{
	const account = accountState();
	<button type="button" data-here onClick={() => account.signIn('ada')}>here</button>
}
`,
	'pages/index.tsrx': `import { accountState, SignInHere } from '../components/account.tsrx';

export default function Home() @{
	const account = accountState();
	<main>
		<p data-status>{account.status}</p>
		<p data-name>{account.name}</p>
		<SignInHere />
		<button type="button" data-there onClick={() => account.signIn('bo')}>there</button>
	</main>
}
`,
};

let root = '';
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-async-method-'));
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

const shown = (page: Page) =>
	page.evaluate(() => [
		document.querySelector('[data-status]')?.textContent,
		document.querySelector('[data-name]')?.textContent,
	]);

async function signInThrough(button: string, name: string) {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	let held: Route | undefined;
	await page.route('**/api/login*', (route) => {
		held = route;
	});
	await page.goto(origin);
	await page.click(button);
	await expect.poll(() => shown(page)).toEqual(['loading', '']);
	await expect.poll(() => held !== undefined).toBe(true);
	expect(new URL(held!.request().url()).searchParams.get('name')).toBe(name);
	await held!.fulfill({ status: 200, contentType: 'text/plain', body: name.toUpperCase() });
	await expect.poll(() => shown(page)).toEqual(['in', name.toUpperCase()]);
	expect(errors).toEqual([]);
	await page.close();
}

test('the server renders the starting values', async () => {
	const response = await fetch(origin);
	expect(response.status).toBe(200);
	const html = await response.text();
	expect(html).toMatch(/data-status[^>]*>out</);
});

test('an async method called in its own file shows its write before the await and the ones after it', async () => {
	await signInThrough('[data-here]', 'ada');
});

test('an async method called from another file shows its write before the await and the ones after it', async () => {
	await signInThrough('[data-there]', 'bo');
});
