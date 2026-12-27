import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser, type Page } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { MARKLESS_DEV_PAGE_EDIT_EVENT } from '@markless/bundler/dev-error';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const withComponent = (text: string) =>
	`import Part from '../components/Part.tsui';\n\n# ${text}\n\n<Part />\n`;
let root = '';
let dev: FixtureDevServer;
let browser: Browser;

const save = async (file: string, source: string) => {
	await mkdir(dirname(join(root, file)), { recursive: true });
	await writeFile(join(root, file), source);
	dev?.changed(join(root, file));
};
// Resolves once the document the tab loads next hears what the dev server sends.
const listening = (tab: Page) =>
	tab
		.waitForEvent('websocket')
		.then((socket) =>
			socket.waitForEvent('framereceived', ({ payload }) =>
				String(payload).includes('"connected"'),
			),
		);
const title = (tab: Page, text: string) =>
	tab.locator('h1', { hasText: new RegExp(`^${text}$`) }).waitFor({ timeout: 20_000 });

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-mdx-save-')));
	await save('pages/words.mdx', '# First\n');
	await save('pages/part.mdx', withComponent('First'));
	await save('pages/alone.mdx', '# First\n');
	await save('pages/other.mdx', '# Other\n');
	await save('components/Part.tsui', 'export default function Part() @{\n\t<b>Part</b>\n}\n');
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	dev = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await dev?.close();
	await rm(root, { recursive: true, force: true });
});

test.each([
	['of words alone', 'words', (text: string) => `# ${text}\n`],
	['with a component', 'part', withComponent],
])(
	'dev server: an open .mdx page %s shows each save, a mistake and its repair',
	async (_, name, source) => {
		const tab = await browser.newPage();
		try {
			const file = `pages/${name}.mdx`;
			let ready = listening(tab);
			await tab.goto(`${dev.origin}/${name}`);
			await ready;
			await title(tab, 'First');

			ready = listening(tab);
			await save(file, source('Second'));
			await title(tab, 'Second');
			await ready;

			ready = listening(tab);
			await save(file, `${source('Third')}\n<Part\n`);
			await tab.getByText('MARKLESS_DEV_RUNTIME_ERROR').first().waitFor({ timeout: 20_000 });
			await ready;

			await save(file, source('Fourth'));
			await title(tab, 'Fourth');
		} finally {
			await tab.close();
		}
	},
);

test('dev server: saving an .mdx page leaves a tab that shows another page alone', async () => {
	const [tab, other] = [await browser.newPage(), await browser.newPage()];
	try {
		const ready = [tab, other].map(listening);
		await tab.goto(`${dev.origin}/alone`);
		const socket = other.waitForEvent('websocket');
		await other.goto(`${dev.origin}/other`);
		await Promise.all(ready);
		await other.evaluate(() => document.body.setAttribute('data-kept', ''));

		const told = (await socket).waitForEvent('framereceived', ({ payload }) =>
			String(payload).includes(MARKLESS_DEV_PAGE_EDIT_EVENT),
		);
		await save('pages/alone.mdx', '# Second\n');
		await title(tab, 'Second');
		await told;
		expect(await other.locator('body[data-kept] h1').textContent()).toBe('Other');
	} finally {
		await tab.close();
		await other.close();
	}
});
