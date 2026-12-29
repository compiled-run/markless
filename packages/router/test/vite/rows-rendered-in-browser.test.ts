import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixtureOutput } from '../support/fixture-build.ts';
import { holdBuildSlot } from '../support/build-slots.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';
import { emptyList } from './rows-in-browser/empty-list.ts';
import { rowUpdates } from './rows-in-browser/row-updates.ts';
import { readComputed } from './rows-in-browser/read-computed.ts';
import { selectOptions } from './rows-in-browser/select-options.ts';
import { pollIn, type BrowserName, type Mode, type RowSet } from './rows-in-browser/rows-app.ts';

const rowSets: readonly RowSet[] = [emptyList, readComputed, selectOptions, rowUpdates];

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

export function Chip({ name }: { readonly name: string }) @{
	<span data-testid="tag">{name}</span>
}

export function Cell({ name }: { readonly name: string }) @{
	<td data-testid="title">{name}</td>
}

export function Badge({ on }: { readonly on: boolean }) @{
	@if (on) { <><i>on</i><i>still on</i></> } @else { <i>off</i> }
}
`;

const notes = `export async function loadNote(ask: number): Promise<string> {
	await new Promise((done) => setTimeout(done, 20));
	return 'note ' + ask;
}
`;

type Feature = 'counter' | 'mark' | 'grow' | 'del' | 'board' | 'note' | 'open' | 'pick';

type Shape = {
	readonly row: string;
	readonly features: ReadonlyArray<Feature>;
	readonly head?: string;
	readonly above?: string;
	readonly empty?: true;
	readonly table?: true;
	readonly module?: string;
	/** What a row's mark text reads once the page's mark counter is at `mark`. */
	readonly markText?: (mark: number, title: string) => string;
	readonly afterReverse?: (page: Page, poll: ReturnType<typeof pollIn>) => Promise<void>;
};

const del = `<button type="button" data-testid="del" onClick={() => (items = items.filter((x) => x.id !== item.id))}>x</button>`;
const grow = `<button type="button" data-testid="grow" onClick={() => (items = items.map((x) => (x.id === item.id ? { ...x, tags: [...x.tags, x.id + '-' + (x.tags.length + 1)] } : x)))}>+</button>`;

const shapes: Record<string, Shape> = {
	pair: {
		row: `<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark" data-mark={item.id + mark}>{item.t + ':' + mark}</span>${del}</li>`,
		features: ['counter', 'mark', 'del'],
		markText: (mark, t) => t + ':' + mark,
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
		row: `<li data-testid="row">@switch (item.kind) { @case 'icon': { <><Icon name={item.t} /><Counter label={item.t} /><span data-testid="size">{'#' + (items.indexOf(item) + 1)}</span></> } @default: { <><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark">{mark}</span></> } }${del}</li>`,
		features: ['counter', 'mark', 'del'],
		afterReverse: async (page, poll) => {
			await poll(() => row(page, 'N3').getByTestId('size').textContent()).toBe('#1');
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
	flip: {
		row: `<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} />@if (mark > 0) { <button type="button" data-testid="open" onClick={() => (items = items.filter((x) => x.id === item.id))}>{'only ' + item.t}</button> } @else { <em>shut</em> }<span data-testid="mark">{mark}</span>${del}</li>`,
		features: ['counter', 'mark', 'open', 'del'],
	},
	pick: {
		row: `<li data-testid="row"><Badge on={item.kind === 'count'} /><b data-testid="title">{item.t}</b>@if (item.kind === 'count') { <><Counter label={item.t} /><button type="button" data-testid="pick" onClick={() => (picked = item.t)}>pick</button><u data-testid="picked">{picked}</u></> } @else { <Icon name="" /> }${del}</li>`,
		head: "	let picked = state('none');",
		features: ['counter', 'pick', 'del'],
	},
	table: {
		row: `<tr data-testid="row"><Cell name={item.t} /><td data-testid="mark" class={mark > 0 ? 'on' : 'off'}>{mark}</td><td><Counter label={item.t} /></td><td>${del}</td></tr>`,
		features: ['counter', 'mark', 'del'],
		table: true,
	},
	groups: {
		row: `<li data-testid="row"><Icon name={item.t} /><ol>@for (const tag of item.tags; key tag) { <li><Chip name={tag} /><Counter label={tag} /><u data-testid="mark">{mark}</u><button type="button" data-testid="drop-tag" onClick={() => (items = items.map((x) => (x.id === item.id ? { ...x, tags: x.tags.filter((one) => one !== tag) } : x)))}>-</button></li> }</ol>${grow}${del}</li>`,
		features: ['counter', 'mark', 'grow', 'del'],
		afterReverse: async (page, poll) => {
			const added = row(page, 'N2');
			await added.getByTestId('drop-tag').last().click();
			await poll(() => added.getByTestId('tag').allTextContents()).toEqual(['n2-1', 'n2-2']);
			expect(await added.getByTestId('mark').allTextContents()).toEqual(['1', '1']);
		},
	},
	unserved: {
		head: '	const doubled = computed(() => mark * 2);',
		row: `<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark">{doubled}</span>${del}</li>`,
		features: ['counter', 'mark', 'del'],
		empty: true,
		markText: (mark) => String(mark * 2),
	},
	try: {
		head: `	let asks = state(0);
	const note = computed(async () => await loadNote(asks));`,
		above: `<button type="button" data-testid="ask" onClick={() => asks++}>Ask</button>`,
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
import { Badge, Cell, Chip, Counter, Icon, Tag } from '../src/parts.tsui';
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
		<button type="button" data-testid="edit" onClick={() => (items = items.map((x) => ({ ...x, t: x.t + '!' })))}>Edit</button>
		${shape.table ? '<table><tbody data-testid="list">' : '<ul data-testid="list">'}
			@for (const item of items; key item.id) {
				${shape.row}
			}
			${shape.table ? '<tr data-testid="tail"><td>tail</td></tr>' : '<li data-testid="tail">tail</li>'}
		${shape.table ? '</tbody></table>' : '</ul>'}
	</main>
}
`;

const board = `import { state } from '@markless/core';
import { Counter, Icon } from './parts.tsui';

type Item = { readonly id: string; readonly t: string; readonly tags: ReadonlyArray<string> };

export function Board({ items, onDrop, tone }: { readonly items: ReadonlyArray<Item>; readonly onDrop: (id: string) => void; readonly tone: string }) @{
	let mark = state(0);

	<section>
		<button type="button" data-testid="bump" onClick={() => mark++}>Mark</button>
		<ul data-testid="list">
			@for (const item of items; key item.id) {
				<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark">{mark}</span><u data-testid="tone">{tone}</u>@if (mark > 0) { <em data-testid="open">{item.t}</em> }<ol>@for (const tag of item.tags; key tag) { <li data-testid="tag"><Counter label={tag} /></li> }</ol><button type="button" data-testid="del" onClick={() => onDrop(item.id)}>x</button></li>
			}
			<li data-testid="tail">tail</li>
		</ul>
	</section>
}
`;

const items = `export type Item = { readonly id: string; readonly t: string; readonly tags: ReadonlyArray<string> };

export async function loadItems(asks: number): Promise<ReadonlyArray<Item>> {
	await new Promise((done) => setTimeout(done, 20));
	return Array.from({ length: asks + 1 }, (_, at) => ({ id: 'i' + at, t: 'I' + at, tags: ['i' + at + '-1'] }));
}
`;

const ownedPages: Record<string, string> = {
	'pages/opened.tsui': `import { state } from '@markless/core';
import { Badge, Counter } from '../src/parts.tsui';

const FIXED = [{ id: 'x', t: 'X' }, { id: 'y', t: 'Y' }];

export default function OpenedPage() @{
	let items = state([{ id: 'a', t: 'A' }, { id: 'b', t: 'B' }]);
	let openId = state('b');
	let mark = state(0);

	<main>
		<button type="button" data-testid="add" onClick={() => (items = [...items, { id: 'c', t: 'C' }])}>Add</button>
		<button type="button" data-testid="reverse" onClick={() => (items = [...items].reverse())}>Reverse</button>
		<button type="button" data-testid="bump" onClick={() => mark++}>Mark</button>
		<ul data-testid="fixed">
			@for (const item of FIXED; key item.id) {
				<li>
					<button type="button" data-testid={'open-' + item.id} onClick={() => (openId = item.id)}>{item.t}</button>
					@if (item.id === openId) { <Counter label={item.t} /> }
				</li>
			}
		</ul>
		<ul data-testid="opened">
			@for (const item of items; key item.id) {
				<li>
					<button type="button" data-testid={'open-' + item.id} onClick={() => (openId = item.id)}>{item.t}</button>
					@if (openId === item.id) {
						<section><Counter label={item.t} /><u data-testid="mark">{mark}</u><button type="button" data-testid="close" onClick={() => (openId = '')}>close</button></section>
					} @else {
						<s>shut</s>
					}
				</li>
			}
		</ul>
		<ul data-testid="switched">
			@for (const item of items; key item.id) {
				<li>@switch (mark) { @case 0: { <b>{item.t}</b> } @default: { <><Badge on={true} /><Counter label={item.t} /></> } }</li>
			}
		</ul>
	</main>
}
`,
	'pages/composed.tsui': `import { state } from '@markless/core';
import { Board } from '../src/board.tsui';

export default function ComposedPage() @{
	let items = state([{ id: 'i0', t: 'I0', tags: ['i0-1'] }]);
	let tone = state('calm');

	<main>
		<button type="button" data-testid="add" onClick={() => (items = [...items, { id: 'i' + items.length, t: 'I' + items.length, tags: ['i' + items.length + '-1'] }])}>Add</button>
		<button type="button" data-testid="tone-up" onClick={() => (tone = 'loud')}>Tone</button>
		<Board items={items} tone={tone} onDrop={(id) => (items = items.filter((x) => x.id !== id))} />
	</main>
}
`,
	'pages/refetched.tsui': `import { computed, state } from '@markless/core';
import { Counter, Icon } from '../src/parts.tsui';
import { loadItems } from '../src/items.ts';

export default function RefetchedPage() @{
	let asks = state(0);
	let mark = state(0);
	let tone = state('calm');
	const items = computed(async () => await loadItems(asks));

	<main>
		<button type="button" data-testid="add" onClick={() => asks++}>Refetch</button>
		<button type="button" data-testid="bump" onClick={() => mark++}>Mark</button>
		<button type="button" data-testid="tone-up" onClick={() => (tone = 'loud')}>Tone</button>
		@try {
			<ul data-testid="list">
				@for (const item of items; key item.id) {
					<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark">{mark}</span><u data-testid="tone">{tone}</u>@if (mark > 0) { <em data-testid="open">{item.t}</em> }<ol>@for (const tag of item.tags; key tag) { <li data-testid="tag"><Counter label={tag} /></li> }</ol><button type="button" data-testid="del" onClick={() => (tone = item.id)}>x</button></li>
				}
				<li data-testid="tail">tail</li>
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`,
	'pages/constant.tsui': `import { computed, state } from '@markless/core';
import { Counter, Icon } from '../src/parts.tsui';

const groups = [
	{ id: 'a', t: 'A', tags: ['a-1', 'a-2'] },
	{ id: 'b', t: 'B', tags: ['b-1'] },
];

export default function ConstantPage() @{
	let mark = state(0);
	const shown = computed(() => groups.slice());

	<main>
		<button type="button" data-testid="bump" onClick={() => mark++}>Mark</button>
		<ul data-testid="list">
			@for (const item of groups; key item.id) {
				<li data-testid="row"><Icon name={item.t} /><Counter label={item.t} /><span data-testid="mark" data-mark={item.id + mark}>{item.t + ':' + mark}</span>@if (mark > 0) { <em data-testid="open">{item.t}</em> }</li>
			}
		</ul>
		<ul>
			@for (const item of shown; key item.id) {
				<li><Icon name={item.t} /><Counter label={item.t} /><u data-testid="plain">{mark}</u><ol>@for (const tag of item.tags; key tag) { <li><Icon name={tag} /><Counter label={tag} /><u data-testid="nested">{mark}</u></li> }</ol></li>
			}
		</ul>
		<ul>
			@for (const item of groups; key item.id) {
				<li><Icon name={item.t} /><Counter label={item.t} />@if (mark > 0) { <Counter label={item.id} /> }<u data-testid="beside">{mark}</u></li>
			}
		</ul>
		<ul>
			@for (const item of groups; key item.id) {
				<li data-testid="host" data-mark={item.id + mark}><Icon name={item.t} /><Counter label={item.t} />@if (item.tags.length > 1) { <em>many</em> }</li>
			}
		</ul>
	</main>
}
`,
};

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
import { ui } from '@markless/ui/vite';

export default { plugins: [ui(), markless(), router()] };
`,
		'document.tsui': document,
		'src/parts.tsui': parts,
		'src/notes.ts': notes,
		'src/board.tsui': board,
		'src/items.ts': items,
		...ownedPages,
		...Object.assign({}, ...rowSets.map((set) => set.files)),
	};
	for (const [name, shape] of Object.entries(shapes))
		files[`pages/${name}.tsui`] = pageSource(pageName(name), shape);
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		join(packagesRoot, 'headless/components'),
		join(root, 'node_modules/@markless/ui'),
		'dir',
	);
	await symlink(
		join(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
}

let buildRoot: string;
let built: BuiltServer;
let dev: FixtureDevServer;
let buildOutput = '';
const browsers: Partial<Record<BrowserName, Browser>> = {};

// Each browser keeps one profile per mode, and its tab while the built app runs, so the app's modules load and compile once, not once a test.
const profiles = new Map<string, { context: BrowserContext; idle: Page[] }>();

async function profileOf(browserName: BrowserName, mode: Mode) {
	const key = `${browserName} ${mode}`;
	let profile = profiles.get(key);
	if (!profile) {
		const context = await browsers[browserName]!.newContext({
			baseURL: mode === 'build' ? built.origin : dev.origin,
		});
		profiles.set(key, (profile = { context, idle: [] }));
	}
	return profile;
}

async function visit(
	browserName: BrowserName,
	mode: Mode,
	path: string,
	run: (page: Page) => Promise<void>,
) {
	const { context, idle } = await profileOf(browserName, mode);
	const page = idle.pop() ?? (await context.newPage());
	try {
		// A dev server compiles on its first request.
		page.setDefaultTimeout(mode === 'dev' ? 20_000 : 2_000);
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
		// A reused tab keeps memory of the pages it showed, which does not fit beside the dev server.
		if (mode === 'dev') return await page.close();
		await page.goto('about:blank');
		for (const event of ['pageerror', 'console', 'request']) page.removeAllListeners(event);
		idle.push(page);
	} catch (error) {
		await page.close();
		throw error;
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

async function journey(browserName: BrowserName, mode: Mode, name: string) {
	const poll = pollIn(mode);
	const shape = shapes[name]!;
	const has = (feature: Feature) => shape.features.includes(feature);
	const before = shape.empty ? [] : ['A'];
	await visit(browserName, mode, `/${name}`, async (page) => {
		expect(await titles(page)).toEqual(before);
		await page.getByTestId('add').click();
		await poll(() => listOrder(page)).toEqual([...before, 'N2', 'tail']);
		const added = row(page, 'N2');
		if (has('counter')) {
			await added.getByTestId('count').first().click();
			await poll(() => added.getByTestId('count').first().textContent()).toMatch(/ 1$/);
			if (!shape.empty)
				expect(await row(page, 'A').getByTestId('count').textContent()).toMatch(/ 0$/);
		}
		if (has('mark')) {
			await page.getByTestId('bump').click();
			await poll(() => added.getByTestId('mark').textContent()).toBe((shape.markText ?? String)(1, 'N2'));
			if (!shape.empty)
				expect(await row(page, 'A').getByTestId('mark').textContent()).toBe(
					(shape.markText ?? String)(1, 'A'),
				);
		}
		if (has('open')) {
			await poll(() => page.getByTestId('open').allTextContents()).toEqual(['only A', 'only N2']);
			expect(await added.getByTestId('count').textContent()).toMatch(/ 1$/);
		}
		if (has('pick')) {
			await added.getByTestId('pick').click();
			await poll(() => page.getByTestId('picked').allTextContents()).toEqual(['N2', 'N2']);
			expect(await added.getByTestId('count').textContent()).toMatch(/ 1$/);
		}
		if (has('grow')) {
			await added.getByTestId('grow').click();
			await poll(() => added.getByTestId('tag').allTextContents()).toEqual(['n2-1', 'n2-2']);
			await added.getByTestId('grow').click();
			await poll(() => added.getByTestId('tag').allTextContents()).toEqual(['n2-1', 'n2-2', 'n2-3']);
		}
		if (has('board')) {
			await poll(() => added.getByTestId('board-tag').textContent()).toBe('board');
			await page.getByTestId('rename').click();
			await poll(() => added.getByTestId('board-tag').textContent()).toBe('renamed');
		}
		if (has('note')) {
			await poll(() => added.getByTestId('note').textContent()).toBe('note 0');
			await page.getByTestId('ask').click();
			await poll(() => page.getByTestId('note').allTextContents()).toEqual(['note 1', 'note 1']);
		}
		await page.getByTestId('add').click();
		await poll(() => listOrder(page)).toEqual([...before, 'N2', 'N3', 'tail']);
		await page.getByTestId('reverse').click();
		await poll(() => listOrder(page)).toEqual(['N3', 'N2', ...before, 'tail']);
		if (has('counter'))
			expect(await row(page, 'N2').getByTestId('count').first().textContent()).toMatch(/ 1$/);
		await shape.afterReverse?.(page, poll);
		await page.getByTestId('drop').click();
		await poll(() => listOrder(page)).toEqual(['N2', ...before, 'tail']);
		const count = await row(page, 'N2').getByTestId('tag').count();
		await page.getByTestId('edit').click();
		await poll(() => listOrder(page)).toEqual(['N2!', ...before.map((title) => title + '!'), 'tail']);
		if (has('grow')) {
			const tags = row(page, 'N2!').getByTestId('tag');
			await expect.poll(() => tags.count()).toBe(count);
			await row(page, 'N2!').getByTestId('grow').click();
			await poll(() => tags.count()).toBe(count + 1);
		}
		if (has('open')) {
			await row(page, 'N2!').getByTestId('open').click();
			await poll(() => listOrder(page)).toEqual(['N2!', 'tail']);
		} else if (has('del')) {
			await row(page, 'N2!').getByTestId('del').click();
			await poll(() => listOrder(page)).toEqual([...before.map((title) => title + '!'), 'tail']);
		}
	});
}

// Between them these hold components, a nested list and a @switch, so they run in both browsers, built and in dev; every other list runs once.
const everywhere = ['switch', 'groups'];

// The dev server keeps about 500 MB for as long as it runs, so no build may run beside it.
function serveDev() {
	let root: string | undefined;
	let release: (() => Promise<void>) | undefined;

	beforeAll(async () => {
		release = await holdBuildSlot();
		root = await writeApp();
		dev = await startFixtureDev(root);
	}, 240_000);

	afterAll(async () => {
		await dev?.close();
		if (root) await rm(root, { recursive: true, force: true });
		await release?.();
	}, 60_000);
}

beforeAll(async () => {
	buildRoot = await writeApp();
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
	browsers.chromium = await launchBrowser(chromium);
	browsers.webkit = await launchBrowser(webkit);
}, 300_000);

afterAll(async () => {
	await built?.close('SIGKILL');
	await browsers.chromium?.close();
	await browsers.webkit?.close();
	if (buildRoot) await rm(buildRoot, { recursive: true, force: true });
}, 60_000);

// A whole dev test took up to 5.8 s on a Mac's efficiency cores.
for (const mode of ['build', 'dev'] as const) describe(mode, { timeout: mode === 'dev' ? 20_000 : 5_000 }, () => {
	if (mode === 'dev') serveDev();

	describe.each(['chromium', 'webkit'] as const)('%s', (browserName) => {
		afterAll(async () => {
			const key = `${browserName} ${mode}`;
			await profiles.get(key)?.context.close();
			profiles.delete(key);
		});

		const runsAll = browserName === 'chromium' && mode === 'build';

		test.each(runsAll ? Object.keys(shapes) : everywhere)(
			'%s: a row the list gains renders in place, wires its handlers and bindings, and later writes still apply',
			(name) => journey(browserName, mode, name),
		);

		for (const set of rowSets)
			set.tests({ browserName, mode, visit: (path, run) => visit(browserName, mode, path, run) });

		if (!runsAll) return;

		test('a row shows the component in the @if or @switch arm page state picks, and the rest of the row stays', async () => {
			await visit(browserName, mode, '/opened', async (page) => {
				const rows = (list: string) =>
					page.getByTestId(list).evaluate((ul) => Array.from(ul.children, (li) => li.textContent!.trim()));
				const count = page.getByTestId('opened').getByTestId('count');
				await expect.poll(() => rows('opened')).toEqual(['Ashut', 'BB 00close']);
				await count.click();
				await expect.poll(() => rows('opened')).toEqual(['Ashut', 'BB 10close']);
				await page.getByTestId('open-x').click();
				await expect.poll(() => rows('fixed')).toEqual(['XX 0', 'Y']);
				await expect.poll(() => rows('opened')).toEqual(['Ashut', 'Bshut']);
				await page.getByTestId('fixed').getByTestId('count').click();
				await expect.poll(() => rows('fixed')).toEqual(['XX 1', 'Y']);
				await page.getByTestId('open-y').click();
				await expect.poll(() => rows('fixed')).toEqual(['X', 'YY 0']);
				const button = await page.getByTestId('open-a').elementHandle();
				await page.getByTestId('open-a').click();
				await expect.poll(() => rows('opened')).toEqual(['AA 00close', 'Bshut']);
				await count.click();
				await page.getByTestId('bump').click();
				await expect.poll(() => rows('opened')).toEqual(['AA 11close', 'Bshut']);
				await expect.poll(() => rows('switched')).toEqual(['onstill onA 0', 'onstill onB 0']);
				await page.getByTestId('switched').getByTestId('count').first().click();
				await expect.poll(() => rows('switched')).toEqual(['onstill onA 1', 'onstill onB 0']);
				expect(await button!.evaluate((node) => node.isConnected)).toBe(true);
				await page.getByTestId('close').click();
				await expect.poll(() => rows('opened')).toEqual(['Ashut', 'Bshut']);
				await page.getByTestId('open-a').click();
				await expect.poll(() => rows('opened')).toEqual(['AA 01close', 'Bshut']);
				await page.getByTestId('add').click();
				await page.getByTestId('open-c').click();
				await expect.poll(() => rows('opened')).toEqual(['Ashut', 'Bshut', 'CC 01close']);
				await count.click();
				await page.getByTestId('reverse').click();
				await expect.poll(() => rows('opened')).toEqual(['CC 11close', 'Bshut', 'Ashut']);
			});
		});

		test.each(['composed', 'refetched'])(
			'%s: a list its page or an async value feeds draws what it gains, and keeps every row live',
			async (name) => {
				await visit(browserName, mode, `/${name}`, async (page) => {
					await expect.poll(() => listOrder(page)).toEqual(['I0', 'tail']);
					await row(page, 'I0').getByTestId('count').first().click();
					await page.getByTestId('add').click();
					await expect.poll(() => listOrder(page)).toEqual(['I0', 'I1', 'tail']);
					expect(await row(page, 'I0').getByTestId('count').first().textContent()).toBe(
						'I0 1',
					);
					const added = row(page, 'I1');
					await added.getByTestId('tag').getByTestId('count').click();
					await expect
						.poll(() => added.getByTestId('count').allTextContents())
						.toEqual(['I1 0', 'i1-1 1']);
					await page.getByTestId('bump').click();
					await page.getByTestId('tone-up').click();
					await expect
						.poll(() => page.getByTestId('mark').allTextContents())
						.toEqual(['1', '1']);
					await expect
						.poll(() => page.getByTestId('tone').allTextContents())
						.toEqual(['loud', 'loud']);
					await expect
						.poll(() => page.getByTestId('open').allTextContents())
						.toEqual(['I0', 'I1']);
					expect(await added.getByTestId('count').allTextContents()).toEqual([
						'I1 0',
						'i1-1 1',
					]);
					await added.getByTestId('del').click();
					if (name === 'composed')
						await expect.poll(() => listOrder(page)).toEqual(['I0', 'tail']);
					else
						await expect
							.poll(() => page.getByTestId('tone').allTextContents())
							.toEqual(['i1', 'i1']);
				});
			},
		);

		test('constant: every row of a list that never changes follows the page, and keeps its components', async () => {
			await visit(browserName, mode, '/constant', async (page) => {
				const texts = (id: string) => page.getByTestId(id).allTextContents();
				const counter = page.getByTestId('row').first().getByTestId('count');
				await counter.click();
				await expect.poll(() => counter.textContent()).toBe('A 1');
				for (const mark of ['1', '2']) {
					await page.getByTestId('bump').click();
					await expect.poll(() => texts('mark')).toEqual(['A:' + mark, 'B:' + mark]);
					await expect.poll(() => texts('plain')).toEqual([mark, mark]);
					await expect.poll(() => texts('nested')).toEqual([mark, mark, mark]);
					await expect.poll(() => texts('beside')).toEqual([mark, mark]);
					await expect.poll(() => texts('open')).toEqual(['A', 'B']);
				}
				expect(
					await page
						.getByTestId('mark')
						.evaluateAll((marks) => marks.map((each) => each.getAttribute('data-mark'))),
				).toEqual(['a2', 'b2']);
				expect(
					await page
						.getByTestId('host')
						.evaluateAll((rows) => rows.map((each) => each.getAttribute('data-mark') + each.querySelectorAll('em').length)),
				).toEqual(['a21', 'b20']);
				await counter.click();
				await expect.poll(() => counter.textContent()).toBe('A 2');
			});
		});
	});
});

test('the build warns about no row the browser renders', () => {
	expect(buildOutput).not.toContain('MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED');
	expect(buildOutput).not.toContain('MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED');
});
