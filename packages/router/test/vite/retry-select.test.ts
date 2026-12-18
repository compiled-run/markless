import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, expect, webkit, type Browser, type BrowserType } from '@playwright/test';
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// A @markless/ui select in a @try arm that Try again builds in the browser opens like a served one.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let built: BuiltServer | undefined;
let dev: FixtureDevServer | undefined;
const browsers = new Map<string, Browser>();

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-retry-select-')));
	await cp(resolve(import.meta.dirname, '../fixtures/retry-select-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'headless/components'), join(root, 'node_modules/@markless/ui'), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root });
	[built, dev] = await Promise.all([
		startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		}),
		startFixtureDev(root),
	]);
}, 240_000);

afterAll(async () => {
	await Promise.all([...browsers.values()].map((browser) => browser.close()));
	await Promise.all([built?.close(), dev?.close()]);
	if (root) await rm(root, { recursive: true, force: true });
});

async function browserOf(type: BrowserType): Promise<Browser> {
	const name = type.name();
	if (!browsers.has(name)) browsers.set(name, await launchBrowser(type));
	return browsers.get(name)!;
}

describe.each([
	['build', () => built!.origin],
	['dev', () => dev!.origin],
] as const)('%s', (_mode, origin) => {
	test.each([chromium, webkit].map((type) => [type.name(), type] as const))(
		'the served select opens and picks in %s',
		async (_name, type) => {
			const page = await (await browserOf(type)).newPage();
			await page.goto(`${origin()}/`);
			await page.waitForLoadState('networkidle');
			await page.getByRole('button', { name: 'State' }).click();
			await page.getByRole('option', { name: 'New' }).click();
			await expect(page.getByText('Picked new')).toBeVisible();
			await expect(page.getByRole('option', { name: 'Any', includeHidden: true })).toHaveAttribute('aria-selected', 'false');
			await page.close();
		},
	);
	test.each([chromium, webkit].map((type) => [type.name(), type] as const))(
		'the select opens and picks after Try again in %s',
		async (_name, type) => {
			const page = await (await browserOf(type)).newPage();
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await page.goto(`${origin()}/?fail`);
			await expect(page.getByRole('alert')).toContainText('Could not load the jobs');
			await page.waitForLoadState('networkidle');

			await page.getByRole('button', { name: 'Try again' }).click();
			await expect(page.getByRole('listitem').first()).toContainText('Leak under the sinks');
			await expect(page.getByRole('alert')).toHaveCount(0);
			await page.getByRole('button', { name: 'State' }).click();
			await page.getByRole('option', { name: 'New' }).click();
			await expect(page.getByText('Picked new')).toBeVisible();
			await expect(page.getByRole('option', { name: 'Any', includeHidden: true })).toHaveAttribute('aria-selected', 'false');
			await page.waitForLoadState('networkidle');
			expect(errors).toEqual([]);
			await page.close();
		},
	);
});
