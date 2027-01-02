import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, webkit, type Browser, type Page } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
const browsers = new Map<string, Browser>();

const post = (title: string, date: string, words: string, more = '') =>
	`---\ntitle: ${title}\ndate: ${date}\n${more}---\n\nimport Counter from '../components/counter.tsui';\n\n${words}\n\n<Counter label="${title}" />\n`;
const TYPE = 'type Details = { title: string; date: string };';

const FILES: Record<string, string> = {
	'posts/launch.mdx': post('Launch', '2026-03-01', 'WORDS OF THE LAUNCH.', 'name: Apollo\n'),
	'posts/second.mdx': post('Second', '2026-01-09', 'WORDS OF THE SECOND.'),
	'posts/plain.md': '---\ntitle: Plain\ndate: 2026-02-11\n---\n\nWORDS OF THE {PLAIN} ONE.\n\n<style>p { letter-spacing: 1px; }</style>\n',
	'posts.ts': `import { files } from '@markless/core';\n${TYPE}\nexport const posts = files<Details>('./posts');\n`,
	'components/counter.tsui': `import { state } from '@markless/core';
export default function Counter({ label }: { readonly label: string }) @{
	let count = state(0);
	<button type="button" data-counter={label} onClick={() => count++}>{label} {count}</button>
}
`,
	'pages/index.tsui': `import { files } from '@markless/core';
${TYPE}
export default function Blog() @{
	const posts = files<Details>('../posts');
	<main>
		@for (const Post of [...posts].sort((a, b) => a.date.localeCompare(b.date)); key Post.fileName) {
			<article>
				<h2>{Post.title}</h2>
				<Post />
			</article>
		}
	</main>
}
`,
	'pages/post/[name].tsui': `import { posts } from '../../posts.ts';
import type { PageProps } from '@markless/router';
export default function One({ params, http }: PageProps) @{
	const Post = posts.find((each) => each.fileName === params.name);
	if (!Post) http.response.status = 404;
	<main>
		<h1>{Post?.title ?? 'No such post'}</h1>
		<Post />
	</main>
}
`,
	'pages/filtered.tsui': `import { computed, state } from '@markless/core';
import { posts } from '../posts.ts';
export default function Filtered() @{
	let word = state('');
	const shown = computed(() => posts.filter((each) => each.title.includes(word)));
	<main>
		<button id="few" type="button" onClick={() => { word = 'Sec'; }}>few</button>
		<button id="all" type="button" onClick={() => { word = ''; }}>all</button>
		<ul>@for (const Post of shown; key Post.fileName) { <li data-row={Post.fileName}><h2>{Post.title}</h2><Post /></li> }</ul>
	</main>
}
`,
	'pages/picked.tsui': `import { state } from '@markless/core';
import { posts } from '../posts.ts';
export default function Picked() @{
	let Post = state<(typeof posts)[number] | undefined>(undefined);
	<main>
		@for (const each of posts; key each.fileName) {
			<button type="button" data-pick={each.fileName} onClick={() => { Post = each; }}>{each.title}</button>
		}
		<section id="shown">@if (Post) { <><h1>{Post.title}</h1> <Post /></> } @else { <p>none</p> }</section>
	</main>
}
`,
	'pages/titles.tsui': `import { state } from '@markless/core';
import { posts } from '../posts.ts';
export default function Titles() @{
	let word = state('');
	<main>
		<button id="few" type="button" onClick={() => { word = 'Sec'; }}>few</button>
		<ul>@for (const post of posts.filter((each) => each.title.includes(word)); key post.fileName) { <li>{post.title}</li> }</ul>
	</main>
}
`,
};

const makeApp = async () => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-drawn-from-folder-')));
	roots.push(root);
	for (const [file, text] of Object.entries(FILES)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), text);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	return root;
};

const visit = async (name: string, address: string, use: (page: Page) => Promise<void>) => {
	const page = await browsers.get(name)!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	try {
		await page.goto(address, { waitUntil: 'load' });
		await use(page);
		expect(errors).toEqual([]);
	} finally {
		await page.close();
	}
};
const press = async (page: Page, within: string, label: string) => {
	const button = page.locator(`${within} [data-counter="${label}"]`);
	await button.click();
	await expect.poll(() => button.textContent(), { timeout: 20_000 }).toBe(`${label} 1`);
};

beforeAll(async () => {
	browsers.set('chromium', await launchBrowser(chromium));
	browsers.set('webkit', await launchBrowser(webkit));
});
afterAll(async () => {
	for (const browser of browsers.values()) await browser.close();
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

const drawsItems = (name: string, origin: () => string) => {
	test(`${name}: every post of a folder, each under its own title and with its own state`, () =>
		visit(name, `${origin()}/`, async (page) => {
			expect(await page.locator('h2').allTextContents()).toEqual(['Second', 'Plain', 'Launch']);
			const text = (await page.locator('main').textContent())!;
			expect(text).toMatch(/Second\s*WORDS OF THE SECOND\.[^]*Plain\s*WORDS OF THE \{PLAIN\} ONE\.[^]*Launch\s*WORDS OF THE LAUNCH\./);
			await press(page, 'main', 'Launch');
			await press(page, 'main', 'Second');
		}));

	test(`${name}: one post for each address, and a page that says when there is none`, async () => {
		await visit(name, `${origin()}/post/launch`, async (page) => {
			expect(await page.locator('h1').textContent()).toBe('Launch');
			expect(await page.locator('main').textContent()).toContain('WORDS OF THE LAUNCH.');
			expect(await page.locator('main').textContent()).not.toContain('WORDS OF THE SECOND.');
			await press(page, 'main', 'Launch');
		});
		expect((await fetch(`${origin()}/post/nothing`)).status).toBe(404);
		await visit(name, `${origin()}/post/nothing`, async (page) => {
			expect((await page.locator('main').textContent())!.trim()).toBe('No such post');
		});
	});

	test(`${name}: a list the page filters keeps drawing the right posts`, () =>
		visit(name, `${origin()}/filtered`, async (page) => {
			expect(await page.locator('[data-row]').count()).toBe(3);
			await press(page, '[data-row=second]', 'Second');
			await page.click('#few');
			await expect.poll(() => page.locator('[data-row]').count(), { timeout: 20_000 }).toBe(1);
			expect(await page.locator('[data-row=second]').textContent()).toContain('WORDS OF THE SECOND.');
			expect(await page.locator('[data-counter="Second"]').textContent()).toBe('Second 1');
			await page.click('#all');
			await expect.poll(() => page.locator('[data-row]').count()).toBe(3);
			expect(await page.locator('[data-row=launch]').textContent()).toContain('WORDS OF THE LAUNCH.');
			await press(page, '[data-row=launch]', 'Launch');
		}));

	test(`${name}: a post picked by a press`, () =>
		visit(name, `${origin()}/picked`, async (page) => {
			expect(await page.locator('#shown').textContent()).toBe('none');
			for (const [file, title, words] of [
				['launch', 'Launch', 'WORDS OF THE LAUNCH.'],
				['plain', 'Plain', 'WORDS OF THE {PLAIN} ONE.'],
				['second', 'Second', 'WORDS OF THE SECOND.'],
			]) {
				await page.click(`[data-pick=${file}]`);
				await expect.poll(() => page.locator('#shown h1').textContent(), { timeout: 20_000 }).toBe(title);
				await expect.poll(() => page.locator('#shown').textContent()).toContain(words);
			}
			await press(page, '#shown', 'Second');
		}));
};

describe('in a built app', () => {
	let server: BuiltServer;
	beforeAll(async () => {
		const root = await makeApp();
		await buildFixture({ root });
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
	});
	afterAll(() => server?.close());

	for (const name of ['chromium', 'webkit']) drawsItems(name, () => server.origin);

	test.each([
		['titles', '#few', []],
		['post/second', '[data-counter="Second"]', ['WORDS OF THE SECOND.']],
	])('/%s is sent the text of no post it does not draw', async (address, button, shown) => {
		const page = await browsers.get('chromium')!.newPage();
		const bodies: Promise<string>[] = [];
		page.on('response', (response) => bodies.push(response.text().catch(() => '')));
		await page.goto(`${server.origin}/${address}`, { waitUntil: 'networkidle' });
		await page.click(button);
		await page.waitForLoadState('networkidle');
		const sent = (await Promise.all(bodies)).join('\n');
		await page.close();
		expect([...new Set(sent.match(/WORDS OF THE [^.]*\./g) ?? [])]).toEqual(shown);
	});
});

describe('in development', () => {
	let root = '';
	let dev: FixtureDevServer;
	beforeAll(async () => {
		root = await makeApp();
		dev = await startFixtureDev(root);
	});
	afterAll(() => dev?.close());

	for (const name of ['chromium', 'webkit']) drawsItems(name, () => dev.origin);

	test('a post added to the folder is drawn by the pages that list it', () =>
		visit('chromium', `${dev.origin}/`, async (page) => {
			const file = join(root, 'posts/third.mdx');
			await writeFile(file, post('Third', '2026-04-01', 'WORDS OF THE THIRD.'));
			dev.added(file);
			await expect
				.poll(() => page.locator('main').textContent(), { timeout: 20_000 })
				.toContain('WORDS OF THE THIRD.');
		}));
});
