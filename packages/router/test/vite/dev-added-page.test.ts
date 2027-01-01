import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const component = (title: string) =>
	`export default function Page() @{\n\t<main>\n\t\t<h1>${title}</h1>\n\t</main>\n}\n`;
let root = '';
let dev: FixtureDevServer;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-added-page-')));
	await mkdir(join(root, 'pages'));
	await writeFile(join(root, 'pages/index.tsui'), component('Home'));
	await writeFile(join(root, 'pages/leaving.tsui'), component('Leaving'));
	await mkdir(join(root, 'api'));
	for (const name of ['leaving', 'staying'])
		await writeFile(join(root, `api/${name}.ts`), `export default () => ({ name: '${name}' });\n`);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	dev = await startFixtureDev(root);
});

afterAll(async () => {
	await dev?.close();
	await rm(root, { recursive: true, force: true });
});

const status = async (path: string) => {
	const response = await fetch(dev.origin + path, { headers: { accept: 'text/html' } });
	await response.text();
	return response.status;
};

test('a page added while the dev server runs opens, also after a page file the router refuses', async () => {
	const browser = await launchBrowser(chromium);
	try {
		// The server reloads every open page when one is added, so this tab stays open and each new page gets its own.
		await (await browser.newPage()).goto(dev.origin);
		const opens = async (file: string, source: string, title: string) => {
			const path = `/${file.replace(/\.\w+$/, '')}`;
			expect(await status(path)).toBe(404);
			await writeFile(join(root, 'pages', file), source);
			dev.added(join(root, 'pages', file));
			await expect.poll(() => status(path), { timeout: 15_000, message: dev.output() }).toBe(200);
			const page = await browser.newPage();
			await page.goto(dev.origin + path);
			expect(await page.locator('h1').textContent()).toBe(title);
			await page.close();
		};
		await opens('written.mdx', '# Written\n', 'Written');
		await opens('component.tsui', component('Component'), 'Component');

		await writeFile(join(root, 'pages/old.tsrx'), component('Old'));
		dev.added(join(root, 'pages/old.tsrx'));
		await expect.poll(() => dev.output(), { timeout: 15_000 }).toContain('MARKLESS_TSRX_FILE_UNSUPPORTED: pages/old.tsrx');
		await opens('later.mdx', '# Later\n', 'Later');
		await opens('later-component.tsui', component('Later component'), 'Later component');
	} finally {
		await browser.close();
	}
});

test('a page the watcher has not reported opens at the first request, by address and by link', async () => {
	await mkdir(join(root, 'pages/guide'));
	await writeFile(join(root, 'pages/guide/[...rest].tsui'), component('Any guide'));
	expect(await status('/guide/unreported')).toBe(200);
	expect(await status('/unreported')).toBe(404);
	await writeFile(join(root, 'pages/unreported.tsui'), component('Unreported'));
	await writeFile(join(root, 'pages/guide/unreported.mdx'), '# Its own page\n');
	const both = await Promise.all([status('/unreported'), status('/unreported')]);
	expect(both, dev.output()).toEqual([200, 200]);
	const guide = await fetch(`${dev.origin}/guide/unreported`, { headers: { accept: 'text/html' } });
	expect(await guide.text()).toContain('Its own page');

	await writeFile(join(root, 'pages/linked.tsui'), component('Linked'));
	const fragment = await fetch(`${dev.origin}/_markless/fragment/linked`);
	expect(await fragment.text(), dev.output()).toContain('Linked');

	const browser = await launchBrowser(chromium);
	try {
		const tab = await browser.newPage();
		await tab.goto(dev.origin);
		await writeFile(join(root, 'pages/same-tab.tsui'), component('Same tab'));
		await tab.goto(`${dev.origin}/same-tab`);
		expect(await tab.locator('h1').textContent()).toBe('Same tab');
	} finally {
		await browser.close();
	}
});

test('a page whose deletion the watcher has not reported answers 404 from the next request, and opens once made again', async () => {
	const pages = { 'unwatched.tsui': component('Unwatched'), 'unwatched-text.mdx': '# Unwatched\n' };
	for (const [file, source] of Object.entries(pages)) {
		const path = `/${file.replace(/\.\w+$/, '')}`;
		await writeFile(join(root, 'pages', file), source);
		expect(await status(path), dev.output()).toBe(200);
		await rm(join(root, 'pages', file));
		expect(await status(path), dev.output()).toBe(404);
		await writeFile(join(root, 'pages', file), source);
		expect(await status(path), dev.output()).toBe(200);
	}
	expect(await status('/')).toBe(200);
});

test('a save the watcher has not reported shows at the next request, in the page and in what it imports', async () => {
	const files = (name: string): Record<string, string> => ({
		'pages/edited.tsui': `import { Card } from '../components/card.tsui';
import { word } from '../components/word.ts';
import '../components/look.css';
export default function Page() @{\n\t<main><h1>${name} page</h1><Card /><i>{word}</i></main>\n}\n`,
		'components/card.tsui': `export function Card() @{\n\t<b>${name} card</b>\n}\n`,
		'components/word.ts': `export const word = '${name} word';\n`,
		'components/look.css': `main { --look: ${name.toLowerCase()}; }\n`,
		'pages/edited-text.mdx': `# ${name} text\n`,
	});
	const save = (file: string, name: string) => writeFile(join(root, file), files(name)[file]!);
	await mkdir(join(root, 'components'));
	for (const file of Object.keys(files(''))) await save(file, 'First');
	const text = async (path: string, accept = 'text/html') =>
		(await fetch(dev.origin + path, { headers: { accept } })).text();
	expect(await text('/edited')).toContain('First card');
	expect(await text('/edited-text')).toContain('First text');
	expect(await text('/components/look.css', 'text/css')).toContain('first');

	for (const name of ['Second', 'First']) {
		for (const [file, path, shown] of [
			['pages/edited.tsui', '/edited', 'page'],
			['components/card.tsui', '/edited', 'card'],
			['components/word.ts', '/edited', 'word'],
			['pages/edited-text.mdx', '/edited-text', 'text'],
		] as const) {
			await save(file, name);
			expect(await text(path), dev.output()).toContain(`${name} ${shown}`);
		}
		await save('components/look.css', name);
		await text('/edited');
		expect(await text('/components/look.css', 'text/css')).toContain(name.toLowerCase());
	}

	const browser = await launchBrowser(chromium);
	try {
		const [open, asking] = [await browser.newPage(), await browser.newPage()];
		await open.goto(`${dev.origin}/edited`);
		await save('components/card.tsui', 'Third');
		await asking.goto(`${dev.origin}/edited`);
		expect(await asking.locator('b').textContent()).toBe('Third card');
		// The report that comes later still reaches the tab that was open all along.
		dev.changed(join(root, 'components/card.tsui'));
		await open.getByText('Third card').waitFor();
	} finally {
		await browser.close();
	}
});

test('an endpoint the watcher has not reported answers from the first request, by its name, method and params', async () => {
	const answer = async (path: string, method = 'GET') => {
		const response = await fetch(dev.origin + path, { method });
		return [response.status, response.ok ? await response.json() : await response.text().then(() => '')];
	};
	const endpoint = (read: string) => `export default ({ params }) => ({ ${read} });\n`;
	expect((await answer('/api/unreported'))[0]).toBe(404);

	await writeFile(join(root, 'api/unreported.ts'), endpoint("is: 'new'"));
	expect(await Promise.all([answer('/api/unreported'), answer('/api/unreported')]), dev.output()).toEqual([
		[200, { is: 'new' }],
		[200, { is: 'new' }],
	]);

	await mkdir(join(root, 'api/teas'));
	await writeFile(join(root, 'api/teas/[id].post.ts'), endpoint('id: params.id'));
	await writeFile(join(root, 'api/teas/[...rest].get.ts'), endpoint('rest: params.rest'));
	expect(await answer('/api/teas/7', 'POST'), dev.output()).toEqual([200, { id: '7' }]);
	expect(await answer('/api/teas/green/cups'), dev.output()).toEqual([200, { rest: 'green/cups' }]);

	// Renamed: one file is gone and another is there.
	await rm(join(root, 'api/unreported.ts'));
	await writeFile(join(root, 'api/renamed.ts'), endpoint("is: 'renamed'"));
	expect(await answer('/api/renamed'), dev.output()).toEqual([200, { is: 'renamed' }]);
	expect((await answer('/api/unreported'))[0]).toBe(404);
	expect(await status('/api/staying')).toBe(200);
});

test.each([
	['an endpoint', 'api/leaving.ts', '/api/leaving'],
	['a page', 'pages/leaving.tsui', '/leaving'],
])('%s deleted while the dev server runs answers 404 from the next request', async (_, file, path) => {
	expect(await status(path)).toBe(200);
	await rm(join(root, file));
	await dev.removed(join(root, file));
	expect(await status(path), dev.output()).toBe(404);
	expect(await status('/api/staying')).toBe(200);
	expect(await status('/')).toBe(200);
});

test('an address no page answers names the file in pages that was meant', async () => {
	await writeFile(join(root, 'pages/shop.tsx'), 'export default () => null;\n');
	await writeFile(join(root, 'pages/Cart.tsui'), component('Cart'));
	dev.added(join(root, 'pages/Cart.tsui'));
	await expect.poll(() => status('/Cart'), { timeout: 15_000, message: dev.output() }).toBe(200);
	expect(dev.output()).not.toMatch(/shop\.tsx|Capital letters/);

	expect(await status('/shop')).toBe(404);
	await expect
		.poll(() => dev.output())
		.toContain('`pages/shop.tsx` is not a page. Pages end in `.tsui`, `.mdx` or `.md`; rename it to `pages/shop.tsui`.');
	expect(await status('/cart')).toBe(404);
	await expect
		.poll(() => dev.output())
		.toContain('`pages/Cart.tsui` answers at `/Cart`. Capital letters count; for `/cart`, rename it to `cart.tsui`.');
});
