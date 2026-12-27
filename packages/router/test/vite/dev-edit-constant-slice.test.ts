import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

const art = (word: string) =>
	`export const art = { stops: ['${word} one', '${word} two'], rest: '${'x'.repeat(2000)}' };\n`;

async function app(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-edit-constant-slice-')));
	roots.push(root);
	for (const folder of ['pages', 'lib', 'node_modules/@markless'])
		await mkdir(join(root, folder), { recursive: true });
	await writeFile(join(root, 'lib/figure.art.ts'), art('old'));
	await writeFile(
		join(root, 'pages/index.tsui'),
		`import { state } from '@markless/core';
import { art } from '../lib/figure.art.ts';

export default function Page() @{
	let stop = state(0);
	<main>
		<button type="button" onClick={() => (stop = 1 - stop)}>next</button>
		<p>{art.stops[stop]}</p>
	</main>
}
`,
	);
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
}

test('dev server: a value picked by state from an imported constant follows an edit of its file', async () => {
	const root = await app();
	const server = await startFixtureDev(root);
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext();
		// Opens the page anew and presses once: the browser then reads the picked value from its own copy.
		const picked = async () => {
			const page = await context.newPage();
			await page.goto(server.origin);
			await page.click('button');
			await page.waitForFunction(() => document.querySelector('p')?.textContent?.endsWith('two'));
			const text = await page.textContent('p');
			await page.close();
			return text;
		};
		expect(await picked()).toBe('old two');

		for (const word of ['new', 'newer']) {
			const file = join(root, 'lib/figure.art.ts');
			await writeFile(file, art(word));
			server.changed(file);
			await expect
				.poll(async () => (await fetch(server.origin)).text(), { timeout: 10_000 })
				.toContain(`${word} one`);
			expect(await picked()).toBe(`${word} two`);
		}
	} finally {
		await browser.close();
		await server.close();
	}
});
