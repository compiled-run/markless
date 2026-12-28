import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { FRAGMENT_PATH_PREFIX } from '../../src/vite/fragment-navigation.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// A link to a page that sets a cookie or clears the browser's data runs that page on the click, never before it.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const page = (name: string, code: string) =>
	[
		"import type { PageProps } from '@markless/router';",
		"import { ran } from '../lib/runs.ts';",
		'export default function Page({ http }: PageProps) @{',
		`\tran('${name}');`,
		`\t${code}`,
		`\t<main><h1>${name}</h1></main>`,
		'}',
	].join('\n');

const files = {
	'lib/runs.ts': [
		'const held = globalThis as typeof globalThis & { pageRuns?: string[] };',
		'export const runs = (held.pageRuns ??= []);',
		'export const ran = (page: string) => void runs.push(page);',
	].join('\n'),
	'api/runs.get.ts': [
		"import { runs } from '../lib/runs.ts';",
		'export default () => Response.json(runs.splice(0));',
	].join('\n'),
	'pages/index.tsui': [
		"import { state } from '@markless/core';",
		"import { Link } from '@markless/router';",
		'export default function Home() @{',
		'\tlet open = state(false);',
		'\t<main>',
		'\t\t<h1>home</h1>',
		'\t\t<Link href="/crew">Crew</Link>',
		'\t\t<Link href="/logout">Log out</Link>',
		'\t\t<button onClick={() => (open = true)}>More</button>',
		'\t\t@if (open) {',
		'\t\t\t<Link href="/wipe">Wipe</Link>',
		'\t\t}',
		'\t</main>',
		'}',
	].join('\n'),
	'pages/crew.tsui': page('crew', "http.response.headers.set('cache-control', 'private');"),
	'pages/logout.tsui': page(
		'logout',
		"http.response.headers.append('set-cookie', 'staff=; Path=/; Max-Age=0');",
	),
	'pages/wipe.tsui': page('wipe', "http.response.headers.set('Clear-Site-Data', '\"cookies\"');"),
	'package.json': '{ "name": "markless-cookie-page-links", "private": true, "type": "module" }\n',
};

let root = '';
let browser: Browser;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-cookie-page-links-'));
	await cp(
		resolve(import.meta.dirname, '../fixtures/idle-links-app/document.tsui'),
		join(root, 'document.tsui'),
	);
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	browser = await launchBrowser(chromium);
}, 60_000);

afterAll(async () => {
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

const startBuild = async () => {
	await buildFixture({ root, router: { prefetch: { idle: 'all' } } });
	return startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
};

describe.each([
	['build', startBuild],
	['dev', () => startFixtureDev(root)],
] as const)('%s', (mode, start) => {
	let origin = '';
	let close: (() => unknown) | undefined;

	beforeAll(async () => {
		const server = await start();
		origin = server.origin;
		close = () => server.close();
	}, 240_000);
	afterAll(async () => {
		await close?.();
	});

	const runs = async (): Promise<string[]> => (await fetch(`${origin}/api/runs`)).json();

	async function signedIn() {
		const context = await browser.newContext();
		await context.addCookies([{ name: 'staff', value: 'ann', url: origin }]);
		const page = await context.newPage();
		const errors: string[] = [];
		const asked: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		page.on('request', (request) => {
			const { pathname } = new URL(request.url());
			if (pathname.startsWith(`${FRAGMENT_PATH_PREFIX}/`))
				asked.push(pathname.slice(FRAGMENT_PATH_PREFIX.length));
		});
		await runs();
		await page.goto(origin);
		await page.evaluate(() => Object.assign(window, { sameDocument: true }));
		const staff = async () => (await context.cookies()).some(({ name }) => name === 'staff');
		// The ordinary link's page run ahead shows that fetching ahead is on and has had its turn.
		const crewRanAhead = async () => {
			await page.getByRole('link', { name: 'Crew' }).hover();
			const seen: string[] = [];
			await expect
				.poll(async () => (seen.push(...(await runs())), seen), { timeout: 20_000 })
				.toContain('crew');
			return seen;
		};
		return { context, page, errors, asked, staff, crewRanAhead };
	}

	test('resting on or pressing a link to a page that sets a cookie does not run it; the click does', async () => {
		const { context, page, errors, asked, staff, crewRanAhead } = await signedIn();
		expect(await crewRanAhead()).not.toContain('logout');
		const link = page.getByRole('link', { name: 'Log out' });
		await link.hover();
		await page.waitForTimeout(500);
		await page.mouse.down();
		await page.waitForTimeout(300);
		expect(await runs()).not.toContain('logout');
		expect(await staff()).toBe(true);
		if (mode === 'build') expect(asked).not.toContain('/logout');

		await page.mouse.up();
		await page.getByRole('heading', { name: 'logout' }).waitFor();
		expect(await runs()).toContain('logout');
		expect(await staff()).toBe(false);
		expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
		expect(errors).toEqual([]);
		await context.close();
	});

	test('a link the page adds later to a page that clears the browser data waits for its click too', async () => {
		const { context, page, errors, staff, crewRanAhead } = await signedIn();
		await crewRanAhead();
		await page.getByRole('button', { name: 'More' }).click();
		const link = page.getByRole('link', { name: 'Wipe' });
		await link.hover();
		await page.waitForTimeout(800);
		expect(await runs()).not.toContain('wipe');
		expect(await staff()).toBe(true);

		await link.click();
		await page.getByRole('heading', { name: 'wipe' }).waitFor();
		await expect.poll(staff).toBe(false);
		expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
		expect(errors).toEqual([]);
		await context.close();
	});

	if (mode === 'build')
		test('the files of the page load ahead of the click', async () => {
			const { context, page, crewRanAhead } = await signedIn();
			await crewRanAhead();
			await page.getByRole('link', { name: 'Log out' }).hover();
			await page.waitForTimeout(500);
			const late: string[] = [];
			page.on('request', (request) => void late.push(new URL(request.url()).pathname));
			await page.getByRole('link', { name: 'Log out' }).click();
			await page.getByRole('heading', { name: 'logout' }).waitFor();
			expect(late.filter((path) => path.endsWith('.js'))).toEqual([]);
			await context.close();
		});
});
