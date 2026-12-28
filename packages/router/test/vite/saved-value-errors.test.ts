import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, firefox, webkit } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { holdBuildSlot } from '../support/build-slots.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// A value saved by an earlier release can make a page throw. The log names the storage() keys the page read,
// so the author knows where to look, and never what the visitor saved.
// CI has no Firefox; it runs where one is installed.
const BROWSERS = [chromium, ...(existsSync(firefox.executablePath()) ? [firefox] : []), webkit];
const packagesRoot = resolve(import.meta.dirname, '../../..');
const HINT = 'may not fit the code any more';

const cartPage = (body = '') => `import { computed, storage } from '@markless/core';

export default function Cart() @{
	let cart = storage('cart', '[]');
	let theme = storage('theme', 'light');
	let unsaved = storage('unsaved', 'no');
	const lines = computed(() => JSON.parse(cart) as string[]);
	${body}

	<main class={theme}>
		<p data-count>{lines.length}</p>
		<p>{unsaved}</p>
	</main>
}
`;

const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'pages/cart.tsui': cartPage(),
	'pages/other.tsui': `import { storage } from '@markless/core';

export default function Other({ url }: { readonly url: URL }) @{
	let theme = storage('theme', 'light');
	if (url.searchParams.has('fail')) throw new Error('not about storage');

	<main class={theme}>Other</main>
}
`,
	'pages/plain.tsui': `export default function Plain() @{
	throw new Error('no storage here');

	<main>Plain</main>
}
`,
};

for (const mode of ['build', 'dev'] as const)
	describe(mode, () => {
		let root: string;
		let app: { readonly origin: string; output(): string; close(): Promise<void> };

		beforeAll(async () => {
			root = await mkdtemp(join(tmpdir(), 'markless-saved-errors-'));
			for (const [path, source] of Object.entries(files)) {
				await mkdir(dirname(join(root, path)), { recursive: true });
				await writeFile(join(root, path), source);
			}
			await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
			for (const pkg of ['core', 'router'])
				await symlink(
					join(packagesRoot, pkg),
					join(root, 'node_modules/@markless', pkg),
					'dir',
				);
			await symlink(
				join(packagesRoot, 'router/node_modules/nitro'),
				join(root, 'node_modules/nitro'),
				'dir',
			);
			if (mode === 'dev') {
				app = await startFixtureDev(root);
				return;
			}
			const releaseSlot = await holdBuildSlot();
			const nodeEnv = process.env.NODE_ENV;
			process.env.NODE_ENV = 'production';
			try {
				await buildFixture({ root });
			} finally {
				if (nodeEnv === undefined) delete process.env.NODE_ENV;
				else process.env.NODE_ENV = nodeEnv;
				await releaseSlot();
			}
			app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
				env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
			});
		}, 600_000);
		afterAll(async () => {
			await app?.close();
			if (root) await rm(root, { recursive: true, force: true });
		}, 60_000);

		async function logOf(path: string, cookie: string) {
			const before = app.output().length;
			const response = await fetch(app.origin + path, { headers: { cookie } });
			const page = await response.text();
			// A pipe can deliver the log after the response.
			await new Promise((done) => setTimeout(done, 300));
			const log = app.output().slice(before);
			return {
				status: response.status,
				page,
				log,
				hints: log.split('\n').filter((line) => line.includes(HINT)),
			};
		}

		test('a failed render names the saved keys it read, once, and not what they hold', async () => {
			const { status, page, log, hints } = await logOf(
				'/cart',
				'markless-cart=my-secret-words; markless-theme=dark',
			);
			expect(status).toBe(500);
			expect(log).toContain('SyntaxError');
			expect(hints).toHaveLength(1);
			expect(hints[0]).toContain("storage('cart'), storage('theme')");
			expect(hints[0]).toContain('JSON.parse');
			expect(hints[0]).not.toContain('unsaved');
			expect(hints[0]).not.toContain('secret');
			expect(hints[0]).not.toContain('dark');
			expect(page).not.toContain(HINT);
		});

		test('a render that works, or read nothing a visitor saved, says nothing', async () => {
			for (const [path, cookie] of [
				['/cart', 'markless-cart=%5B1%5D'],
				['/other?fail', 'session=1'],
				['/plain', 'markless-cart=words'],
			] as const)
				expect((await logOf(path, cookie)).hints).toEqual([]);
		});

		for (const type of BROWSERS)
			test(`${type.name()}: the correction that throws in the browser says it in dev alone`, async () => {
				const browser = await launchBrowser(type);
				try {
					const context = await browser.newContext({ baseURL: app.origin });
					await context.addInitScript(() => {
						if (localStorage.getItem('cart') === null)
							localStorage.setItem('cart', 'my-secret-words');
					});
					const page = await context.newPage();
					const said: string[] = [];
					page.on('console', (message) => said.push(message.text()));
					// WebKit reports a rejection as "Unhandled Promise Rejection: SyntaxError: ...", so its name is not the error's.
					page.on('pageerror', (error) =>
						said.push(`thrown ${error.name}: ${error.message}`),
					);
					await page.goto('/cart');
					const hints = () => said.filter((line) => line.includes(HINT));
					await expect
						.poll(() => said.join('\n'))
						.toMatch(/^thrown (?:Unhandled Promise Rejection: )?SyntaxError: /m);
					if (mode === 'dev') {
						await expect.poll(() => hints().length).toBe(1);
						expect(hints()[0]).toContain("storage('cart')");
						expect(hints()[0]).not.toContain('secret');
						expect(hints()[0]).not.toContain('unsaved');
						expect(hints()[0]).not.toContain('theme');
					} else {
						await page.waitForTimeout(500);
						expect(hints()).toEqual([]);
					}
					expect(await page.evaluate(() => localStorage.getItem('cart'))).toBe(
						'my-secret-words',
					);
				} finally {
					await browser.close();
				}
			}, 30_000);
	});
