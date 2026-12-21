import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixtureOutput } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A keyed row that no row template or single-component build covers is rendered in the browser whole when the list gains it: it lands in place, wires its handlers and bindings, and its nested rows grow.
const packagesRoot = resolve(import.meta.dirname, '../../..');

const document = `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`;

const parts = `import { state } from '@markless/core';

export function Icon({ name }: { readonly name: string }) @{
	<i data-testid="title">{name}</i>
}

export function Counter({ label }: { readonly label: string }) @{
	let presses = state(0);

	<button type="button" data-testid="count" onClick={() => presses++}>{label + ' ' + presses}</button>
}

export function Tag({ name }: { readonly name: string }) @{
	<li data-testid="tag">{name}</li>
}
`;

const notes = `export async function loadNote(): Promise<string> {
	await new Promise((done) => setTimeout(done, 20));
	return 'note';
}
`;

type Feature = 'counter' | 'mark' | 'grow' | 'del' | 'board' | 'note';

type Shape = {
	readonly row: string;
	readonly features: ReadonlyArray<Feature>;
	readonly head?: string;
	readonly above?: string;
	readonly empty?: true;
	readonly module?: string;
	/** What a row's mark text reads once the page's mark counter is at `mark`. */
	readonly markText?: (mark: number) => string;
	readonly afterReverse?: (page: Page) => Promise<void>;
};

const del = `<button type="button" data-testid="del" onClick={() => (items = items.filter((x) => x.id !== item.id))}>x</button>`;
const grow = `<button type="button" data-testid="grow" onClick={() => (items = items.map((x) => (x.id === item.id ? { ...x, tags: [...x.tags, x.id + '-' + (x.tags.length + 1)] } : x)))}>+</button>`;

const shapes: Record<string, Shape> = {
	pair: {
		row: `<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark">{mark}</span>${del}</li>`,
		features: ['counter', 'mark', 'del'],
	},
	nested: {
		row: `<li data-testid="row"><Icon name={item.t} /><ol>@for (const tag of item.tags; key tag) { <li data-testid="tag">{tag}</li> }</ol>${grow}${del}</li>`,
		features: ['grow', 'del'],
	},
	'nested-parts': {
		row: `<li data-testid="row"><b data-testid="title">{item.t}</b><ol>@for (const tag of item.tags; key tag) { <Tag name={tag} /> }</ol>${grow}</li>`,
		features: ['grow'],
	},
	switch: {
		row: `<li data-testid="row">@switch (item.kind) { @case 'icon': { <><Icon name={item.t} /><Counter label={item.t} /><span data-testid="size">{items.length}</span></> } @default: { <><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark">{mark}</span></> } }${del}</li>`,
		features: ['counter', 'mark', 'del'],
		afterReverse: async (page) => {
			await expect.poll(() => row(page, 'N3').getByTestId('size').textContent()).toBe('3');
		},
	},
	board: {
		module: `const board = shared(() => {
	const box = state({ label: 'board' });
	return {
		...box,
		rename() {
			box.label = 'renamed';
		},
	};
}, { scope: 'subtree' });

function BoardTag() @{
	const b = board();

	<em data-testid="board-tag">{b.label}</em>
}`,
		head: '	const b = board();',
		above: `<button type="button" data-testid="rename" onClick={() => b.rename()}>Rename</button><p data-testid="board">{b.label}</p>`,
		row: `<li data-testid="row"><Icon name={item.t} /><BoardTag />${del}</li>`,
		features: ['board', 'del'],
	},
	unserved: {
		head: '	const doubled = computed(() => mark * 2);',
		row: `<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark">{doubled}</span>${del}</li>`,
		features: ['counter', 'mark', 'del'],
		empty: true,
		markText: (mark) => String(mark * 2),
	},
	try: {
		head: '	const note = computed(async () => await loadNote());',
		row: `<li data-testid="row"><Icon name={item.t} />@try { <span data-testid="note">{note}</span> } @pending { <span data-testid="note">…</span> }${del}</li>`,
		features: ['note', 'del'],
	},
};

type Item = {
	readonly id: string;
	readonly t: string;
	readonly kind: string;
	readonly tags: ReadonlyArray<string>;
};
const seed: Item = { id: 'a', t: 'A', kind: 'count', tags: ['a-1'] };

const pageSource = (
	name: string,
	shape: Shape,
) => `import { computed, shared, state } from '@markless/core';
import { Counter, Icon, Tag } from '../src/parts.tsrx';
import { loadNote } from '../src/notes.ts';

type Item = { readonly id: string; readonly t: string; readonly kind: string; readonly tags: ReadonlyArray<string> };

${shape.module ?? ''}

export default function ${name}() @{
	let items = state<ReadonlyArray<Item>>(${shape.empty ? '[]' : JSON.stringify([seed])});
	let mark = state(0);
	let made = state(1);
${shape.head ?? ''}

	<main>
		${shape.above ?? ''}
		<button type="button" data-testid="add" onClick={() => {
			made++;
			items = [...items, { id: 'n' + made, t: 'N' + made, kind: made % 2 === 0 ? 'count' : 'icon', tags: ['n' + made + '-1'] }];
		}}>Add</button>
		<button type="button" data-testid="drop" onClick={() => (items = items.slice(1))}>Drop</button>
		<button type="button" data-testid="reverse" onClick={() => (items = [...items].reverse())}>Reverse</button>
		<button type="button" data-testid="bump" onClick={() => mark++}>Mark</button>
		<ul data-testid="list">
			@for (const item of items; key item.id) {
				${shape.row}
			}
			<li data-testid="tail">tail</li>
		</ul>
	</main>
}
`;

const pageName = (key: string) =>
	key
		.split('-')
		.map((part) => part[0]!.toUpperCase() + part.slice(1))
		.join('') + 'Page';

async function writeApp(): Promise<string> {
	const root = await realpath(
		await mkdtemp(join(tmpdir(), 'markless-rows-rendered-in-browser-')),
	);
	const files: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		'document.tsrx': document,
		'src/parts.tsrx': parts,
		'src/notes.ts': notes,
	};
	for (const [name, shape] of Object.entries(shapes))
		files[`pages/${name}.tsrx`] = pageSource(pageName(name), shape);
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		join(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
}

let buildRoot: string;
let devRoot: string;
let built: BuiltServer;
let dev: FixtureDevServer;
let buildOutput = '';
const browsers: Partial<Record<'chromium' | 'webkit', Browser>> = {};

beforeAll(async () => {
	[buildRoot, devRoot] = await Promise.all([writeApp(), writeApp()]);
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		buildOutput = await buildFixtureOutput({
			root: buildRoot,
			configFile: join(buildRoot, 'vite.config.ts'),
			logLevel: 'warn',
		});
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	built = await startBuiltServer(join(buildRoot, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	dev = await startFixtureDev(devRoot);
	browsers.chromium = await launchBrowser(chromium);
	browsers.webkit = await launchBrowser(webkit);
}, 300_000);

afterAll(async () => {
	await built?.close();
	await dev?.close();
	await browsers.chromium?.close();
	await browsers.webkit?.close();
	if (buildRoot) await rm(buildRoot, { recursive: true, force: true });
	if (devRoot) await rm(devRoot, { recursive: true, force: true });
}, 60_000);

async function visit(
	browserName: 'chromium' | 'webkit',
	mode: 'build' | 'dev',
	path: string,
	run: (page: Page) => Promise<void>,
) {
	const context = await browsers[browserName]!.newContext({
		baseURL: mode === 'build' ? built.origin : dev.origin,
	});
	try {
		const page = await context.newPage();
		page.setDefaultTimeout(5_000);
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('console', (message) => {
			if (message.type() === 'error') errors.push(message.text());
		});
		const response = await page.goto(path);
		expect(response?.status(), mode === 'dev' ? dev.output() : '').toBe(200);
		await page.waitForLoadState('networkidle');
		try {
			await run(page);
		} catch (error) {
			throw new Error(`${String(error)}\npage errors: ${errors.join('\n')}`);
		}
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

const titles = (page: Page) => page.getByTestId('title').allTextContents();
const row = (page: Page, t: string) =>
	page
		.getByTestId('row')
		.filter({ has: page.getByTestId('title').getByText(t, { exact: true }) });
// Every row sits before the list's trailing element, in collection order.
const listOrder = (page: Page) =>
	page
		.getByTestId('list')
		.evaluate((list) =>
			Array.from(list.children, (child) =>
				child.getAttribute('data-testid') === 'tail'
					? 'tail'
					: (child.querySelector('[data-testid="title"]')?.textContent ?? '?'),
			),
		);

async function journey(browserName: 'chromium' | 'webkit', mode: 'build' | 'dev', name: string) {
	const shape = shapes[name]!;
	const has = (feature: Feature) => shape.features.includes(feature);
	const before = shape.empty ? [] : ['A'];
	await visit(browserName, mode, `/${name}`, async (page) => {
		expect(await titles(page)).toEqual(before);
		await page.getByTestId('add').click();
		await expect.poll(() => listOrder(page)).toEqual([...before, 'N2', 'tail']);
		const added = row(page, 'N2');
		if (has('counter')) {
			await added.getByTestId('count').click();
			await expect.poll(() => added.getByTestId('count').textContent()).toMatch(/ 1$/);
			if (!shape.empty)
				expect(await row(page, 'A').getByTestId('count').textContent()).toMatch(/ 0$/);
		}
		if (has('mark')) {
			await page.getByTestId('bump').click();
			await expect
				.poll(() => added.getByTestId('mark').textContent())
				.toBe((shape.markText ?? String)(1));
			if (!shape.empty)
				expect(await row(page, 'A').getByTestId('mark').textContent()).toBe(
					(shape.markText ?? String)(1),
				);
		}
		if (has('grow')) {
			await added.getByTestId('grow').click();
			await expect
				.poll(() => added.getByTestId('tag').allTextContents())
				.toEqual(['n2-1', 'n2-2']);
			await added.getByTestId('grow').click();
			await expect
				.poll(() => added.getByTestId('tag').allTextContents())
				.toEqual(['n2-1', 'n2-2', 'n2-3']);
		}
		if (has('board')) {
			await expect.poll(() => added.getByTestId('board-tag').textContent()).toBe('board');
			await page.getByTestId('rename').click();
			await expect.poll(() => added.getByTestId('board-tag').textContent()).toBe('renamed');
		}
		if (has('note'))
			await expect.poll(() => added.getByTestId('note').textContent()).toBe('note');
		await page.getByTestId('add').click();
		await expect.poll(() => listOrder(page)).toEqual([...before, 'N2', 'N3', 'tail']);
		await page.getByTestId('reverse').click();
		await expect.poll(() => listOrder(page)).toEqual(['N3', 'N2', ...before, 'tail']);
		if (has('counter'))
			expect(await row(page, 'N2').getByTestId('count').textContent()).toMatch(/ 1$/);
		await shape.afterReverse?.(page);
		await page.getByTestId('drop').click();
		await expect.poll(() => listOrder(page)).toEqual(['N2', ...before, 'tail']);
		if (has('del')) {
			await row(page, 'N2').getByTestId('del').click();
			await expect.poll(() => listOrder(page)).toEqual([...before, 'tail']);
		}
	});
}

describe.each(['chromium', 'webkit'] as const)('%s', (browserName) => {
	describe.each(['build', 'dev'] as const)('%s', (mode) => {
		test.fails.each(Object.keys(shapes).filter((name) => name !== 'nested-parts'))(
			'%s: a row the list gains renders in place, wires its handlers and bindings, and later writes still apply',
			(name) => journey(browserName, mode, name),
		);

		test('nested-parts: a row whose nested rows hold a component grows like the others', () =>
			journey(browserName, mode, 'nested-parts'));
	});
});

test.fails('the build warns about no row the browser renders', () => {
	expect(buildOutput).not.toContain('MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED');
});
