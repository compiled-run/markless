import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, webkit, type Browser, type Page } from '@playwright/test';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
const browsers = new Map<string, Browser>();

const makeApp = async () => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-drawn-posts-')));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/drawn-posts-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
};

/** Opens `address`, runs `use`, and fails on any error the page threw. */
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
const text = (page: Page, selector: string) => page.locator(selector).textContent();
const says = (page: Page, selector: string, words: string) =>
	expect.poll(() => text(page, selector), { timeout: 20_000 }).toBe(words);
const looks = (page: Page, selector: string, property: 'color' | 'letterSpacing', value: string) =>
	expect
		.poll(
			() =>
				page
					.locator(selector)
					.evaluate((element, name) => getComputedStyle(element)[name], property),
			{ timeout: 20_000 },
		)
		.toBe(value);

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

const drawsPosts = (name: string, origin: () => string) => {
	test(`${name}: a post drawn twice keeps its own state in each place, beside two other posts`, () =>
		visit(name, `${origin()}/`, async (page) => {
			expect(await text(page, 'main > h1')).toBe('Launch day');
			expect(await text(page, '#tags')).toBe('news, rockets');
			expect(await text(page, '#none')).toBe('0');
			const md = (await text(page, '#md'))!;
			expect(md.trimStart().startsWith("import counter from '../components/counter.tsui'")).toBe(
				true,
			);
			expect(md.endsWith('The last words of the launch post.\n')).toBe(true);

			await page.click('#again [data-counter]');
			await says(page, '#again [data-counter]', 'likes 1');
			await page.click('#again [data-counter]');
			await says(page, '#again [data-counter]', 'likes 2');
			expect(await text(page, '#first [data-counter]')).toBe('likes 0');
			await page.click('#second [data-counter]');
			await says(page, '#second [data-counter]', 'claps 1');
			await page.click('#page');
			await says(page, '#page', 'page 1');
			expect(await text(page, '#plain')).toContain('No details and nothing to press.');
		}));

	test(`${name}: a post brings its words, ids and styles, the last style winning`, () =>
		visit(name, `${origin()}/`, async (page) => {
			expect(await text(page, '#first p code')).toBe('a < b && {c}');
			expect(await text(page, '#first pre code')).toBe(
				"const launch = { at: '10:00' };\n  // two spaces stay\n",
			);
			expect(await text(page, '#first [data-tone=calm]')).toBe('Words inside a note.');
			expect(await page.locator('#first svg path').getAttribute('stroke-width')).toBe('2');
			expect(await page.locator('#first input[type=checkbox]').count()).toBe(2);
			await looks(page, '#first #later', 'letterSpacing', '3px');
			await looks(page, '#first [data-counter]', 'color', 'rgb(1, 2, 3)');
		}));

	test(`${name}: a post in an @if and in the rows of an @for`, () =>
		visit(name, `${origin()}/places`, async (page) => {
			expect(await page.locator('#arm [data-counter]').count()).toBe(0);
			await page.click('#toggle');
			await says(page, '#arm [data-counter]', 'claps 0');
			await page.click('#arm [data-counter]');
			await says(page, '#arm [data-counter]', 'claps 1');
			await page.click('#toggle');
			await expect.poll(() => page.locator('#arm [data-counter]').count()).toBe(0);

			await page.click('[data-row=two] [data-counter]');
			await says(page, '[data-row=two] [data-counter]', 'claps 1');
			expect(await text(page, '[data-row=one] [data-counter]')).toBe('claps 0');
			await page.click('#add');
			await expect.poll(() => page.locator('[data-row]').count()).toBe(3);
			await page.locator('[data-row]').last().locator('[data-counter]').click();
			await expect
				.poll(() => page.locator('[data-row]').last().locator('[data-counter]').textContent())
				.toBe('claps 1');
			expect(await text(page, '[data-row=two] [data-counter]')).toBe('claps 1');
		}));

	test(`${name}: one file is a page and a part of another page, and reads the same in both`, async () => {
		const drawn: string[] = [];
		for (const address of ['story', 'both'])
			await visit(name, `${origin()}/${address}`, async (page) => {
				drawn.push(
					await page.locator('h2').evaluate((heading) => `${heading.id} ${heading.innerHTML}`),
				);
				await page.click('[data-counter]');
				await says(page, '[data-counter]', 'story 1');
			});
		expect(drawn[0]).toBe(drawn[1]);
	});

	test(`${name}: posts through a list of exports, a value through a script, and the file as plain text`, () =>
		visit(name, `${origin()}/through`, async (page) => {
			expect(await text(page, 'h1')).toBe('Launch day');
			await page.click('#drawn [data-counter]');
			await says(page, '#drawn [data-counter]', 'claps 1');
			await page.click('#loud');
			await says(page, '#loud', 'LAUNCH DAY');
			expect(await text(page, '#raw')).toBe(
				await readFile(
					resolve(import.meta.dirname, '../fixtures/drawn-posts-app/writing/second.mdx'),
					'utf8',
				),
			);
		}));

	test(`${name}: one import is the post as a tag and its details everywhere else`, () =>
		visit(name, `${origin()}/named`, async (page) => {
			expect(await text(page, 'main > h1')).toBe('Launch day');
			expect(await text(page, '#called')).toBe('Apollo 12');
			expect(await text(page, 'main > h2')).toBe('Plain words');
			expect(await text(page, 'main > h3')).toBe('Launch day');
			await page.click('#read');
			await says(page, '#read', 'Second post');
			expect(await text(page, '#words h1')).toBe('{braces} and a < b');
			await page.click('#launch [data-counter]');
			await says(page, '#launch [data-counter]', 'likes 1');
			await page.click('#second [data-counter]');
			await says(page, '#second [data-counter]', 'claps 1');
			await page.click('#barrel [data-counter=claps]');
			await says(page, '#barrel [data-counter=claps]', 'claps 1');
			expect(await text(page, '#barrel [data-counter=likes]')).toBe('likes 0');
		}));

	test(`${name}: a post passed on by a component file, and its details in a computed, a prop and rows`, () =>
		visit(name, `${origin()}/passed`, async (page) => {
			expect(await text(page, 'main > h1')).toBe('Plain words');
			await page.click('#line');
			await says(page, '#line', 'Plain words x2');
			expect(await text(page, '[data-card="Launch day, Second post"]')).toBe('Plain words');
			expect(await text(page, '[data-row="2"]')).toContain('2 Second post');
			await page.click('[data-row="2"] [data-counter]');
			await says(page, '[data-row="2"] [data-counter]', 'claps 1');
			await page.click('#launch [data-counter]');
			await says(page, '#launch [data-counter]', 'likes 1');
		}));

	test(`${name}: a handler reads the details at the top of a post`, () =>
		visit(name, `${origin()}/title`, async (page) => {
			await page.click('#title');
			await says(page, '#title', 'Launch day');
		}));

	test(`${name}: a .md post is plain Markdown wherever it is drawn, and a file another plugin reads stays its own`, () =>
		visit(name, `${origin()}/plain`, async (page) => {
			const source = await readFile(
				resolve(import.meta.dirname, '../fixtures/drawn-posts-app/writing/words.md'),
				'utf8',
			);
			expect(await text(page, 'main > h1')).toBe('Plain words');
			expect((await text(page, '#md'))!.trimStart().startsWith('# {braces} and a < b')).toBe(true);
			expect(await text(page, '#raw')).toBe(source);
			expect(await text(page, '#shout')).toBe('READ BY THE PLUGIN OF THE APP.');
			expect(await text(page, '#first h1')).toBe('{braces} and a < b');
			expect(await text(page, '#first')).toContain("import Nothing from './nothing.tsui';");
			expect(await text(page, '#notes h2')).toBe('A plain page that is also a post');
			await looks(page, '#first .wide', 'letterSpacing', '4px');
			await page.click('#toggle');
			await says(page, '#arm h1', '{braces} and a < b');
			await page.click('#toggle');
			await expect.poll(() => page.locator('#arm h1').count()).toBe(0);
			await page.click('#add');
			await expect.poll(() => page.locator('[data-row] h1').count()).toBe(2);
		}));

	test(`${name}: posts drawn two components below an .mdx page`, () =>
		visit(name, `${origin()}/library`, async (page) => {
			expect(await text(page, '#shelf h1')).toBe('{braces} and a < b');
			await page.click('#shelf [data-counter]');
			await says(page, '#shelf [data-counter]', 'claps 1');
		}));

	test(`${name}: a .md page that another page draws is still a page`, () =>
		visit(name, `${origin()}/notes`, async (page) => {
			expect(await text(page, 'h2')).toBe('A plain page that is also a post');
		}));
};

const drawsItems = (name: string, origin: () => string) => {
	test(`${name}: every post of a folder, each under its own title and with its own state`, () =>
		visit(name, `${origin()}/blog`, async (page) => {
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
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
	});
	afterAll(() => server?.close());

	for (const name of ['chromium', 'webkit']) {
		drawsPosts(name, () => server.origin);
		drawsItems(name, () => server.origin);
	}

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

	test.each([
		[
			'title',
			'Launch day',
			['The last words of the launch post.', 'two spaces stay', 'rockets', 'letter-spacing'],
		],
		[
			'named-title',
			'Launch day',
			['The last words of the launch post.', 'two spaces stay', 'rockets', 'Apollo', 'letter-spacing'],
		],
		['plain-title', 'Plain words', ['The last words of the plain post.', 'letter-spacing']],
	])(
		'/%s, whose handler reads only the title, is sent none of the post',
		async (address, title, unread) => {
			const page = await browsers.get('chromium')!.newPage();
			const bodies: Promise<string>[] = [];
			page.on('response', (response) => bodies.push(response.text().catch(() => '')));
			await page.goto(`${server.origin}/${address}`, { waitUntil: 'networkidle' });
			await page.click('#title');
			await says(page, '#title', title);
			await page.waitForLoadState('networkidle');
			const sent = (await Promise.all(bodies)).join('\n');
			await page.close();
			expect(sent).toContain(title);
			for (const words of unread) expect(sent).not.toContain(words);
		},
	);

	test('a page that only draws a post is sent none of its details', async () => {
		const page = await browsers.get('chromium')!.newPage();
		const bodies: Promise<string>[] = [];
		page.on('response', (response) => bodies.push(response.text().catch(() => '')));
		await page.goto(`${server.origin}/drawn`, { waitUntil: 'networkidle' });
		await page.click('[data-counter]');
		await says(page, '[data-counter]', 'likes 1');
		await page.waitForLoadState('networkidle');
		const sent = (await Promise.all(bodies)).join('\n');
		await page.close();
		expect(sent).toContain('The last words of the launch post.');
		for (const words of ['Launch day', 'rockets', 'Apollo']) expect(sent).not.toContain(words);
	});
});

describe('in development', () => {
	let root = '';
	let dev: FixtureDevServer;
	beforeAll(async () => {
		root = await makeApp();
		dev = await startFixtureDev(root, { plugin: join(root, 'app-markdown.ts') });
	});
	afterAll(() => dev?.close());

	for (const name of ['chromium', 'webkit']) drawsPosts(name, () => dev.origin);
	drawsItems('chromium', () => dev.origin);

	test('a post added to the folder is drawn by the pages that list it', () =>
		visit('chromium', `${dev.origin}/blog`, async (page) => {
			const file = join(root, 'posts/third.mdx');
			await writeFile(file, '---\ntitle: Third\ndate: 2026-04-01\n---\n\nWORDS OF THE THIRD.\n');
			dev.added(file);
			await expect
				.poll(() => page.locator('main').textContent(), { timeout: 20_000 })
				.toContain('WORDS OF THE THIRD.');
		}));

	test('saving a post updates the page that draws it', () =>
		visit('chromium', `${dev.origin}/`, async (page) => {
			const file = join(root, 'writing/launch.mdx');
			const before = await readFile(file, 'utf8');
			await writeFile(
				file,
				before
					.replace('title: Launch day', 'title: Landing day')
					.replace('The last words of', 'The final words of')
					.replace('letter-spacing: 3px', 'letter-spacing: 5px'),
			);
			dev.changed(file);
			await says(page, 'main > h1', 'Landing day');
			await expect
				.poll(() => text(page, '#first'), { timeout: 20_000 })
				.toContain('The final words of');
			expect(await text(page, '#md')).toContain('The final words of');
			await looks(page, '#first #later', 'letterSpacing', '5px');
			await page.click('#first [data-counter]');
			await says(page, '#first [data-counter]', 'likes 1');
		}));

	test('saving a .md post updates the page that draws it', () =>
		visit('chromium', `${dev.origin}/plain`, async (page) => {
			const file = join(root, 'writing/words.md');
			const before = await readFile(file, 'utf8');
			await writeFile(
				file,
				before
					.replace('title: Plain words', 'title: Plainer words')
					.replace('The last words of', 'The final words of'),
			);
			dev.changed(file);
			await says(page, 'main > h1', 'Plainer words');
			await expect
				.poll(() => text(page, '#first'), { timeout: 20_000 })
				.toContain('The final words of');
		}));
});
