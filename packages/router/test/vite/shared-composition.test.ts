import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A shared() factory that calls another definition: a cart whose label reads the account.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const documentSource = `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`;

const accountSource = `import { computed, shared, state } from '@markless/core';

export const accountState = shared(() => {
	const user = state({ name: '' });
	const signedIn = computed(() => user.name !== '');
	return {
		...user,
		signedIn,
		signIn(name: string) {
			user.name = name;
		},
	};
});
`;

const cartDefinition = `export const cartState = shared(() => {
	const account = accountState();
	const cart = state({ count: 0 });
	const label = computed(() => (account.signedIn ? account.name + ' has ' : 'guest has ') + cart.count);
	return {
		...cart,
		label,
		add() {
			cart.count = cart.count + (account.signedIn ? 10 : 1);
		},
		claim() {
			account.signIn('cy');
		},
	};
});
`;

const pageBody = (name: string) => `export default function ${name}() @{
	const account = accountState();
	const cart = cartState();
	<main>
		<p data-label>{cart.label}</p>
		<button type="button" data-sign-in onClick={() => account.signIn('ada')}>sign in</button>
		<button type="button" data-add onClick={() => cart.add()}>add</button>
	</main>
}
`;

const cartOnlyPage = (importLine: string) => `import { Link } from '@markless/router';
${importLine}

export default function CartOnly() @{
	const cart = cartState();
	<main>
		<p data-label>{cart.label}</p>
		<button type="button" data-add onClick={() => cart.add()}>add</button>
		<button type="button" data-claim onClick={() => cart.claim()}>claim</button>
		<Link href="/" data-home>home</Link>
	</main>
}
`;

// One app holds both layouts: the cart in its own file, and a cart defined beside the page that reads it.
const files = {
	'components/account.tsrx': accountSource,
	'components/cart.tsrx': `import { computed, shared, state } from '@markless/core';
import { accountState } from './account.tsrx';

${cartDefinition}`,
	'pages/index.tsrx': `import { accountState } from '../components/account.tsrx';
import { cartState } from '../components/cart.tsrx';

${pageBody('Home')}`,
	'pages/inline.tsrx': `import { computed, shared, state } from '@markless/core';
import { accountState } from '../components/account.tsrx';

${cartDefinition}
${pageBody('Inline')}`,
	'pages/cart.tsrx': cartOnlyPage(`import { cartState } from '../components/cart.tsrx';`),
};

const label = (page: Page) => page.evaluate(() => document.querySelector('[data-label]')?.textContent);

let root = '';
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-composition-'));
	for (const [file, source] of Object.entries({ ...files, 'document.tsrx': documentSource })) {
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

async function open(path: string) {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(origin + path);
	return { page, errors };
}

for (const [layout, path] of [
	['cart in its own file', '/'],
	['cart beside the page that reads it', '/inline'],
] as const) {
	test(`${layout}: the server renders the cart label from the account`, async () => {
		const response = await fetch(origin + path);
		expect(response.status).toBe(200);
		expect(await response.text()).toMatch(/data-label[^>]*>guest has 0</);
	});

	test(`${layout}: signing in and adding update the label the cart derives from the account`, async () => {
		const { page, errors } = await open(path);
		await page.click('[data-add]');
		await expect.poll(() => label(page)).toBe('guest has 1');
		await page.click('[data-sign-in]');
		await expect.poll(() => label(page)).toBe('ada has 1');
		await page.click('[data-add]');
		await expect.poll(() => label(page)).toBe('ada has 11');
		expect(errors).toEqual([]);
		await page.close();
	});

	test(`${layout}: signing in as the first press updates the label`, async () => {
		const { page, errors } = await open(path);
		await page.click('[data-sign-in]');
		await expect.poll(() => label(page)).toBe('ada has 0');
		expect(errors).toEqual([]);
		await page.close();
	});
}

test("a cart method that calls the account's own method signs the account in, as the first press", async () => {
	const { page, errors } = await open('/cart');
	await page.click('[data-claim]');
	await expect.poll(() => label(page)).toBe('cy has 0');
	await page.click('[data-add]');
	await expect.poll(() => label(page)).toBe('cy has 10');
	expect(errors).toEqual([]);
	await page.close();
});

test('a page that imports only the cart derives its label from the account', async () => {
	const response = await fetch(`${origin}/cart`);
	expect(response.status).toBe(200);
	expect(await response.text()).toMatch(/data-label[^>]*>guest has 0</);
	const { page, errors } = await open('/cart');
	await page.click('[data-add]');
	await expect.poll(() => label(page)).toBe('guest has 1');
	await page.click('[data-home]');
	await page.waitForSelector('[data-sign-in]');
	await page.click('[data-sign-in]');
	await expect.poll(() => label(page)).toBe('ada has 1');
	await page.click('[data-add]');
	await expect.poll(() => label(page)).toBe('ada has 11');
	expect(errors).toEqual([]);
	await page.close();
});
