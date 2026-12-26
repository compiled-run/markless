import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import type { Browser, Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A page that asks only for its values when its address changes repaints every row that shows one of them.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let server: BuiltServer;
let browser: Browser;

const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
	'document.tsrx': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`,
	'server/shelf.ts': `import { hostname } from 'node:os';

const keeper = hostname() ? 'kept' : 'lost';

export async function shelf(search: string) {
	const sort = new URLSearchParams(search).get('sort') ?? 'title';
	await new Promise((done) => setTimeout(done, 5));
	return { keeper, params: { sort } };
}
`,
	'pages/columns.tsrx': `import { computed } from '@markless/core';
import { navigate, type PageProps } from '@markless/router';
import { shelf } from '../server/shelf.ts';

const COLUMNS = [
	{ field: 'title', label: 'Title' },
	{ field: 'author', label: 'Author' },
];

export default function Columns({ url }: PageProps) @{
	const page = computed(async () => shelf(url.search));

	@try {
		<main data-page="columns">
			<p data-sort>{page.params.sort}</p>
			@for (const c of COLUMNS; key c.field) {
				<button type="button" data-column={c.field} aria-pressed={page.params.sort === c.field ? 'true' : 'false'} onClick={() => void navigate('/columns?sort=' + c.field)}>
					{c.label}
					<i hidden={page.params.sort !== c.field}>sorted</i>
				</button>
			}
		</main>
	} @pending {
		<p>loading</p>
	}
}
`,
	'components/named.tsrx': `export function Named({ name, chosen }: { name: string; chosen: string }) @{
	<b data-named={chosen}>{name}</b>
}
`,
	'pages/reads.tsrx': `import { computed, state } from '@markless/core';
import { navigate, type PageProps } from '@markless/router';
import { Named } from '../components/named.tsrx';
import { shelf } from '../server/shelf.ts';

const FIELDS = [{ field: 'title' }, { field: 'author' }];

export default function Reads({ url }: PageProps) @{
	const page = computed(async () => shelf(url.search));
	let own = state([{ field: 'title' }, { field: 'author' }]);

	@try {
		<main data-page="reads">
			<button type="button" data-go onClick={() => void navigate('/reads?sort=author')}>by author</button>
			<ul data-text>
				@for (const f of FIELDS; key f.field) {
					<li>{f.field + ' of ' + page.params.sort}</li>
				}
			</ul>
			<ul data-if>
				@for (const f of FIELDS; key f.field) {
					<li>
						@if (page.params.sort === f.field) {
							<i>now</i>
						}
					</li>
				}
			</ul>
			<ul data-child>
				@for (const f of FIELDS; key f.field) {
					<li><Named name={f.field} chosen={page.params.sort} /></li>
				}
			</ul>
			<ul data-state>
				@for (const f of own; key f.field) {
					<li>{f.field + ' of ' + page.params.sort}</li>
				}
			</ul>
			<button type="button" data-add onClick={() => (own = [...own, { field: 'year' }])}>add</button>
		</main>
	} @pending {
		<p>loading</p>
	}
}
`,
};

async function open(path: string): Promise<{ page: Page; errors: string[]; asked: string[] }> {
	const page = await browser.newPage();
	const errors: string[] = [];
	const asked: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('request', (request) => {
		if (request.url().includes('/_markless/values/')) asked.push(request.url());
	});
	await page.goto(`${server.origin}${path}`);
	return { page, errors, asked };
}

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-asked-rows-')));
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	browser = await launchBrowser();
}, 180_000);

afterAll(async () => {
	await browser?.close();
	await server?.close();
	await rm(root, { recursive: true, force: true });
});

test('rows of a fixed list follow the values asked for', async () => {
	const { page, errors, asked } = await open('/columns');
	const columns = () =>
		page.locator('[data-column]').evaluateAll((all) =>
			all.map((el) => `${el.getAttribute('aria-pressed')} ${el.querySelector('i')?.hidden}`),
		);
	expect(await columns()).toEqual(['true false', 'false true']);
	await page.locator('[data-column="author"]').click();
	await expect.poll(columns).toEqual(['false true', 'true false']);
	expect(await page.locator('[data-sort]').textContent()).toBe('author');
	expect(errors).toEqual([]);
	expect(asked.length).toBe(1);
	await page.close();
});

test('text, an @if and a child in a row follow the values asked for, and so do rows held in state', async () => {
	const { page, errors, asked } = await open('/reads');
	const rows = () =>
		page.evaluate(() => {
			const of = (list: string, read: (li: Element) => unknown) => [...document.querySelectorAll(`[${list}] li`)].map(read);
			return {
				text: of('data-text', (li) => li.textContent),
				branch: of('data-if', (li) => li.textContent!.trim()),
				child: of('data-child', (li) => li.querySelector('[data-named]')?.getAttribute('data-named')),
				state: of('data-state', (li) => li.textContent),
			};
		});
	expect(await rows()).toEqual({
		text: ['title of title', 'author of title'],
		branch: ['now', ''],
		child: ['title', 'title'],
		state: ['title of title', 'author of title'],
	});
	await page.locator('[data-go]').click();
	await expect.poll(rows).toEqual({
		text: ['title of author', 'author of author'],
		branch: ['', 'now'],
		child: ['author', 'author'],
		state: ['title of author', 'author of author'],
	});
	await page.locator('[data-add]').click();
	await expect.poll(async () => (await rows()).state).toEqual(['title of author', 'author of author', 'year of author']);
	expect(errors).toEqual([]);
	expect(asked.length).toBe(1);
	await page.close();
});
