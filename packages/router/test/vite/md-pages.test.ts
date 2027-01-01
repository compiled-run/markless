import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser, type Page } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const cleanups: Array<() => Promise<void> | void> = [];
let browser: Browser;

beforeAll(async () => {
	browser = await launchBrowser(chromium);
});
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});
afterAll(() => browser?.close());

const PLAIN = `---
title: Not shown
---

# Plain

Write {braces} and a < b to <jo@example.com>.

import tea from 'pot'

export const cup = 1

One<br>two.

<details>
<summary>More</summary>

Some **bold** words.

</details>

[Story](/story)
`;
const FILES: Record<string, string> = {
	'document.tsui': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';
export default function Document({ children }: { readonly children?: Children }) @{
	<Html><head><meta charset="utf-8" /><title>Mixed</title></head><body><nav><a href="/">Home</a></nav>{children}</body></Html>
}
`,
	'components/Counter.tsui': `import { state } from '@markless/core';
export default function Counter() @{
	let count = state(0);
	<button type="button" onClick={() => count++}>{count}</button>
}
`,
	'pages/index.tsui': `import { Link } from '@markless/router';
import note from '../notes/note.md?raw';
import plain from './plain.md?raw';
export default function Home() @{
	<main><h1>Home</h1><p id="note">{note}</p><p id="source">{plain}</p><Link href="/plain">Plain</Link></main>
}
`,
	'pages/plain.md': PLAIN,
	'pages/story.mdx': `import Counter from '../components/Counter.tsui';\n\n# Story\n\n<Counter />\n\n[Plain](/plain)\n`,
	'pages/guide/[...rest].md': '# Any guide\n',
	'pages/404.md': '# Lost\n',
	'notes/note.md': '# A {note}\n',
};

async function app(files = FILES): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-md-pages-')));
	cleanups.push(() => rm(root, { recursive: true, force: true }));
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
	return root;
}

async function openPage(url: string): Promise<{ readonly page: Page; readonly errors: string[] }> {
	const page = await browser.newPage();
	cleanups.push(() => page.close());
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(url);
	return { page, errors };
}

const showsPlain = async (page: Page) => {
	await page.locator('h1', { hasText: 'Plain' }).waitFor();
	const text = await page.innerText('body');
	for (const line of [
		'Write {braces} and a < b to jo@example.com.',
		"import tea from 'pot'",
		'export const cup = 1',
		'One\ntwo.',
	])
		expect(text).toContain(line);
	expect(text).not.toContain('Not shown');
	expect(text).not.toContain('bold');
	await page.click('summary');
	await page.locator('details[open] strong', { hasText: 'bold' }).waitFor();
};

const walksBothWays = async (origin: string) => {
	const { page, errors } = await openPage(origin);
	expect(await page.textContent('#note')).toBe(FILES['notes/note.md']);
	expect(await page.textContent('#source')).toBe(PLAIN);
	// A full page load would drop the mark.
	await page.evaluate(() => document.documentElement.setAttribute('data-kept', ''));
	await page.click('a[href="/plain"]');
	await showsPlain(page);
	await page.click('a[href="/story"]');
	await page.locator('h1', { hasText: 'Story' }).waitFor();
	await page.click('button');
	await expect.poll(() => page.textContent('button')).toBe('1');
	await page.click('a[href="/plain"]');
	await showsPlain(page);
	await page.goBack();
	await page.locator('h1', { hasText: 'Story' }).waitFor();
	expect(await page.locator('html[data-kept]').count()).toBe(1);
	expect(errors).toEqual([]);
};

const html = async (url: string) => {
	const response = await fetch(url, { headers: { accept: 'text/html' } });
	return { status: response.status, text: await response.text() };
};

test('a build serves, prerenders, types and links .md pages beside .mdx and .tsui ones', async () => {
	const root = await app();
	await buildFixture({ root, nitro: { routeRules: { '/plain': { prerender: true } } } });

	const written = await readFile(join(root, '.output/public/plain/index.html'), 'utf8');
	expect(written).toContain("<p>import tea from 'pot'</p>");
	const types = await readFile(join(root, '.output/markless/types/routes.d.ts'), 'utf8');
	expect(types).toContain('"/plain"');
	expect(types).toContain('"/guide/[...rest]"');

	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	cleanups.push(() => server.close());
	expect((await html(`${server.origin}/guide/a/b`)).text).toContain('<h1>Any guide</h1>');
	expect(await html(`${server.origin}/nowhere`)).toMatchObject({
		status: 404,
		text: expect.stringContaining('<h1>Lost</h1>'),
	});
	await walksBothWays(server.origin);
});

test('a build stops at a README and at two files for one address', async () => {
	const root = await app({ 'pages/index.md': '# Home\n', 'pages/guide/Readme.md': '# Notes\n' });
	await expect(buildFixture({ root })).rejects.toThrow(
		'MARKLESS_README_IN_PAGES: pages/guide/Readme.md would be a page of your site at /guide/Readme',
	);
	await rm(join(root, 'pages/guide/Readme.md'));
	await writeFile(join(root, 'pages/about.md'), '# About\n');
	await writeFile(join(root, 'pages/about.mdx'), '# About\n');
	await expect(buildFixture({ root })).rejects.toThrow(
		'Route conflict: /about is defined by both:\n- pages/about.md\n- pages/about.mdx',
	);
});

test('the dev server shows .md pages and follows a page added, saved and deleted', async () => {
	// It starts without an .md page, so the first one arrives while it runs.
	const { 'pages/plain.md': _, 'pages/404.md': __, 'pages/guide/[...rest].md': ___, ...rest } = FILES;
	const root = await app({ ...rest, 'pages/index.tsui': "export default function Home() @{ <h1>Home</h1> }\n" });
	const dev = await startFixtureDev(root);
	cleanups.push(() => dev.close());
	expect((await html(`${dev.origin}/late`)).status).toBe(404);

	const file = join(root, 'pages/late.md');
	await writeFile(file, '# First {one}\n');
	dev.added(file);
	expect(await html(`${dev.origin}/late`), dev.output()).toMatchObject({
		status: 200,
		text: expect.stringContaining('<h1>First {one}</h1>'),
	});
	const { page } = await openPage(`${dev.origin}/late`);
	await page.waitForLoadState('networkidle');
	await writeFile(file, '# Second\n');
	dev.changed(file);
	await page.locator('h1', { hasText: 'Second' }).waitFor({ timeout: 20_000 });

	await rm(file);
	await dev.removed(file);
	expect((await html(`${dev.origin}/late`)).status).toBe(404);

	await writeFile(join(root, 'pages/plain.md'), PLAIN);
	dev.added(join(root, 'pages/plain.md'));
	await writeFile(join(root, 'pages/index.tsui'), FILES['pages/index.tsui']!);
	dev.changed(join(root, 'pages/index.tsui'));
	await expect.poll(async () => (await html(dev.origin)).text, { timeout: 20_000 }).toContain('id="note"');
	await walksBothWays(dev.origin);
	const { page: hashed } = await openPage(`${dev.origin}/#/plain`);
	await showsPlain(hashed);
});
