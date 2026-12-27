import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// A value the browser works out again reaches a file that reads from the disk: the dev page says so at the press.

vi.setConfig({ testTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const files = {
	'lots.txt': 'lamp\nchair\n',
	'lots.ts': [
		"import { readFile } from 'node:fs/promises';",
		'export async function lotsLike(word: string): Promise<string[]> {',
		"\tconst text = await readFile('lots.txt', 'utf8');",
		"\treturn text.split('\\n').filter((lot) => lot.includes(word));",
		'}',
	].join('\n'),
	'pages/index.tsui': [
		"import { computed, state } from '@markless/core';",
		"import { lotsLike } from '../lots.ts';",
		'export default function Lots() @{',
		"\tlet word = state('lamp');",
		'\tconst lots = computed(async () => await lotsLike(word));',
		'\t<main>',
		"\t\t<button onClick={() => (word = 'chair')}>Chairs</button>",
		'\t\t@try {',
		'\t\t\t<b>{lots[0]}</b>',
		'\t\t} @pending {',
		'\t\t\t<b>pending</b>',
		'\t\t} @catch (error) {',
		'\t\t\t<b>failed</b>',
		'\t\t}',
		'\t</main>',
		'}',
	].join('\n'),
	'package.json': '{ "name": "markless-server-code-dev", "private": true, "type": "module" }\n',
};

test('the open page names the file that needs Node, how it was reached and what to write instead', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-server-code-dev-'));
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
	await writeFile(
		join(root, 'lots.ts'),
		files['lots.ts'].replace("'lots.txt'", JSON.stringify(join(root, 'lots.txt'))),
	);
	const dev = await startFixtureDev(root);
	const browser = await launchBrowser(chromium);
	try {
		const page = await browser.newPage();
		await page.goto(dev.origin);
		await page.getByText('lamp', { exact: true }).waitFor();
		const shown = page.locator('markless-dev-error-overlay');
		expect(await shown.count()).toBe(0);

		await page.getByRole('button', { name: 'Chairs' }).click();
		await shown.waitFor({ state: 'attached', timeout: 20_000 }).catch(() => {
			throw new Error(`no error page over the open page; the server printed:\n${dev.output()}`);
		});
		const text = await shown.evaluate((node) => node.shadowRoot!.textContent!);
		expect(text).toContain('MARKLESS_NODE_IN_BROWSER');
		expect(text).toContain('→ lots.ts');
		expect(text).toContain('imports "node:fs/promises", a Node built-in module');
		expect(text).toContain('fetch an API route');
		expect(dev.output()).toContain('imports "node:fs/promises", a Node built-in module');

		await writeFile(
			join(root, 'lots.ts'),
			'export const lotsLike = async (word: string): Promise<string[]> => [word];',
		);
		// The repair reloads the page; a press on the page being left would be lost.
		const reloaded = page.waitForEvent('load', { timeout: 20_000 });
		dev.changed(join(root, 'lots.ts'));
		await reloaded;
		await page.getByText('lamp', { exact: true }).waitFor();
		expect(await shown.count()).toBe(0);
		await page.getByRole('button', { name: 'Chairs' }).click();
		await page.getByText('chair', { exact: true }).waitFor();
		expect(await shown.count()).toBe(0);
	} finally {
		await browser.close();
		await dev.close();
		await rm(root, { recursive: true, force: true });
	}
});
