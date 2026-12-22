import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BUILD_PREFIX, MARKLESS_BYTE_ATTRIBUTION } from '../../../bundler/src/build/chunking.ts';
import { buildFixtureOutput, type FixtureBuildError } from '../support/fixture-build.ts';
import { behaviourInModuleConst } from './found-defects/behaviour-in-module-const.ts';
import { behaviourInputs } from './found-defects/behaviour-inputs.ts';
import { layoutChildren } from './found-defects/layout-children.ts';
import { modalInIfArm } from './found-defects/modal-in-if-arm.ts';
import { port } from './found-defects/port.ts';
import { propDecidedArm } from './found-defects/prop-decided-arm.ts';
import { saveFromArrow } from './found-defects/save-from-arrow.ts';
import { saveReload } from './found-defects/save-reload.ts';
import type { FoundDefects } from './found-defects/shared-app.ts';
import { widgetPerArm } from './found-defects/widget-per-arm.ts';
import { rowsRenderedInBrowser } from './rows-in-browser/rows-rendered-in-browser.ts';

// Defects an app author worked around, each reduced to a neutral page on a production build. A `test.fails` pins one that
// still reproduces; its fix turns the test red until `.fails` is removed. One build serves these pages and those of the
// sets below, because a build costs more than the tests of most sets.

vi.setConfig({ testTimeout: 60_000 });

const alsoFound: readonly FoundDefects[] = [
	behaviourInputs,
	behaviourInModuleConst,
	layoutChildren,
	modalInIfArm,
	port,
	propDecidedArm,
	rowsRenderedInBrowser,
	saveFromArrow,
	saveReload,
	widgetPerArm,
];

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let browser: Browser;
let app: BuiltServer;
let buildOutput = '';

// A held page's data waits on api/held until the test opens its gate through api/release, so the shell always streams first.
const heldPage = (extra: { readonly imports?: string; readonly state?: string; readonly body?: string } = {}) =>
	`import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
${extra.imports ?? ''}
export default function Held({ url }: PageProps) @{
	let taps = state(0);
	let picks = state(0);
	${extra.state ?? ''}
	const items = computed(async () => {
		const response = await fetch(\`\${url.origin}/api/held\${url.search}\`);
		return (await response.json()) as string[];
	});

	<main>
		${extra.body ?? ''}
		<button type="button" data-testid="tap" onClick={() => taps++}>Tap</button>
		<output data-testid="taps">{taps}</output>
		@try {
			<section>
				<ul>
					@for (const item of items; key item) {
						<li>
							<button type="button" data-testid="item" onClick={() => picks++}>{item}</button>
						</li>
					}
				</ul>
				<output data-testid="picks">{picks}</output>
			</section>
		} @pending {
			<p data-testid="pending">Loading</p>
		}
	</main>
}
`;

const rowsPage = (start: string) => `import { state } from '@markless/core';

function Row({ row }: { readonly row: { readonly id: number; readonly label: string } }) @{
	<li data-testid="row">{row.label}</li>
}

export default function Rows() @{
	let rows = state(${start} as { id: number; label: string }[]);

	<main>
		<button type="button" onClick={() => rows.push({ id: rows.length + 1, label: \`row \${rows.length + 1}\` })}>Add</button>
		<ul>
			@for (const row of rows; key row.id) {
				<Row row={row} />
			}
		</ul>
	</main>
}
`;

const inArm = (family: string, widget: string, state = '') => `import { state } from '@markless/core';
import { ${family} } from '@markless/ui';

export default function InArm() @{
	let shown = state(false);
	${state}

	<main>
		<button type="button" data-testid="show" onClick={() => (shown = true)}>Show</button>
		@if (shown) {
			${widget}
		}
	</main>
}
`;

const choicePage = (wrapped: boolean, forwarded: boolean) => `import type { Children } from '@markless/core';
import { computed, state } from '@markless/core';
import { select } from '@markless/ui';

type Choice = { readonly value: string; readonly label: string };

function Frame({ children }: { readonly children?: Children }) @{
	let wide = state(true);

	<div data-wide={wide}>
		<button type="button" onClick={() => (wide = !wide)}>Width</button>
		{children}
	</div>
}

function ChoiceSelect({
	choices,
	chosen,
	onChoose,
}: {
	readonly choices: readonly Choice[];
	readonly chosen: string;
	readonly onChoose: (value: string) => void;
}) @{
	const shown = computed(() => choices.find((choice) => choice.value === chosen)?.label ?? 'Choose');

	<select.root name="fruit" value={chosen} onChange={${forwarded ? 'onChoose' : '(next: string) => onChoose(next)'}}>
		<select.label>Fruit</select.label>
		<select.trigger data-testid="trigger">{shown}</select.trigger>
		<select.field />
		<select.content>
			@for (const choice of choices; key choice.value) {
				<select.item value={choice.value} data-testid={choice.value}>
					<select.itemlabel>{choice.label}</select.itemlabel>
				</select.item>
			}
		</select.content>
	</select.root>
}

export default function Choosing() @{
	let fruit = state('banana');
	const choices = [
		{ value: 'apple', label: 'Apple' },
		{ value: 'banana', label: 'Banana' },
		{ value: 'cherry', label: 'Cherry' },
	];

	${wrapped ? '<Frame>' : '<div>'}
		<ChoiceSelect choices={choices} chosen={fruit} onChoose={(next: string) => (fruit = next)} />
		<output data-testid="fruit">{fruit}</output>
	${wrapped ? '</Frame>' : '</div>'}
}
`;

const paintedPage = (inIf: boolean) => `import { state } from '@markless/core';
import { paint } from '../lib/paint.ts';

function Canvas({ word }: { readonly word: string }) @{
	<div data-testid="canvas" attach={paint(word)}></div>
}

export default function Painted() @{
	let open = state(${!inIf});

	<main>
		<button type="button" data-testid="open" onClick={() => (open = true)}>Open</button>
		${inIf ? '@if (open) {\n\t\t\t<Canvas word="blue" />\n\t\t}' : '<Canvas word="blue" />'}
	</main>
}
`;

// The page keys its data on whatever `gate` reads from the url, so each spelling puts a different value in the key.
const searchedPage = (gate: string) => `import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { Link } from '@markless/router';

export default function Searched({ url }: PageProps) @{
	const items = computed(async () => {
		const gate = ${gate};
		const response = await fetch(\`\${url.origin}/api/held?gate=\${gate}\`);
		return ((await response.json()) as string[]).map((item) => \`\${item} \${gate}\`);
	});

	<main>
		<Link data-testid="next" href={url.pathname + '?gate=' + url.pathname.slice(1) + '-next'} prefetch={false}>Next</Link>
		<Link data-testid="unrelated" href={url.pathname + '?gate=' + url.pathname.slice(1) + '-next&sort=new'} prefetch={false}>Sort</Link>
		@try {
			<ul>
				@for (const item of items; key item) {
					<li data-testid="item">{item}</li>
				}
			</ul>
		} @pending {
			<p data-testid="pending">Loading</p>
		}
	</main>
}
`;

const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';

export default { plugins: [ui(), markless(), router()] };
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
	'lib/gate.ts': `type Gate = { readonly opened: Promise<void>; readonly open: () => void };
const gates = new Map<string, Gate>();
export const asked = new Map<string, number>();

export function gate(name: string): Gate {
	let found = gates.get(name);
	if (!found) {
		let open = () => {};
		const opened = new Promise<void>((done) => (open = done));
		found = { opened, open };
		gates.set(name, found);
	}
	return found;
}
`,
	'api/held.ts': `import type { EndpointHttpContext } from '@markless/router';
import { asked, gate } from '../lib/gate.ts';

export default async function held({ url }: EndpointHttpContext) {
	const name = url.searchParams.get('gate') ?? '';
	asked.set(name, (asked.get(name) ?? 0) + 1);
	await gate(name).opened;
	return Response.json(['first', 'second']);
}
`,
	'api/held-count.ts': `import type { EndpointHttpContext } from '@markless/router';
import { asked } from '../lib/gate.ts';

export default function count({ url }: EndpointHttpContext) {
	return Response.json(asked.get(url.searchParams.get('gate') ?? '') ?? 0);
}
`,
	'api/save.ts': `export default function save() {
	return Response.json(true);
}
`,
	'api/release.ts': `import type { EndpointHttpContext } from '@markless/router';
import { gate } from '../lib/gate.ts';

export default function release({ url }: EndpointHttpContext) {
	gate(url.searchParams.get('gate') ?? '').open();
	return Response.json(true);
}
`,
	'lib/mark.ts': `export function mark(element: HTMLElement): void {
	element.dataset.started = 'yes';
}
`,
	'lib/paint.ts': `export const paint = (word: string) => (box: HTMLElement) => {
	void import('./painted.ts').then(({ painted }) => {
		box.textContent = painted(word);
	});
};
`,
	'lib/painted.ts': `export function painted(word: string): string {
	return \`painted \${word}\`;
}
`,
	'pages/rows.tsrx': rowsPage("[{ id: 1, label: 'row 1' }]"),
	'pages/empty-rows.tsrx': rowsPage('[]'),
	'pages/accordion-in-arm.tsrx': inArm(
		'accordion',
		`<accordion.root>
				<accordion.item value="one">
					<accordion.itemlabel>
						<accordion.itemtrigger data-testid="trigger">One</accordion.itemtrigger>
					</accordion.itemlabel>
					<accordion.itemcontent data-testid="content">First answer</accordion.itemcontent>
				</accordion.item>
			</accordion.root>`,
	),
	'components/picks.tsrx': `import { shared, state } from '@markless/core';

export const picksState = shared(
	() => {
		const picks = state({ chosen: [] as string[] });

		return {
			...picks,
			toggle(value: string) {
				picks.chosen = picks.chosen.includes(value)
					? picks.chosen.filter((chosen) => chosen !== value)
					: [...picks.chosen, value];
			},
		};
	},
	{ scope: 'subtree' },
);

export function PicksRoot({ chosen = [], children }: { readonly chosen?: string[]; readonly children?: unknown }) @{
	const picks = picksState();
	picks.chosen = chosen;

	<div>{children}</div>
}

export function PicksItem({ value, children }: { readonly value: string; readonly children?: unknown }) @{
	const picks = picksState();

	<button type="button" data-testid="trigger" aria-pressed={picks.chosen.includes(value)} onClick={() => picks.toggle(value)}>
		{children}
	</button>
}
`,
	'pages/picks-in-arm.tsrx': `import { state } from '@markless/core';
import { PicksItem, PicksRoot } from '../components/picks.tsrx';

export default function PicksInArm() @{
	let shown = state(false);

	<main>
		<button type="button" data-testid="show" onClick={() => (shown = true)}>Show</button>
		@if (shown) {
			<PicksRoot chosen={['one']}>
				<PicksItem value="one">One</PicksItem>
				<PicksItem value="two">Two</PicksItem>
			</PicksRoot>
		}
	</main>
}
`,
	'pages/picks-around-arm.tsrx': `import { state } from '@markless/core';
import { PicksItem, PicksRoot } from '../components/picks.tsrx';

export default function PicksAroundArm() @{
	let shown = state(false);

	<main>
		<button type="button" data-testid="show" onClick={() => (shown = true)}>Show</button>
		<PicksRoot chosen={['one']}>
			<PicksItem value="one">One</PicksItem>
			@if (shown) {
				<PicksItem value="one">One again</PicksItem>
			}
		</PicksRoot>
	</main>
}
`,
	'pages/collapsible-in-arm.tsrx': inArm(
		'collapsible',
		`<collapsible.root>
				<collapsible.trigger data-testid="trigger">More</collapsible.trigger>
				<collapsible.content data-testid="content">Hidden text</collapsible.content>
			</collapsible.root>`,
	),
	'pages/pagination-in-arm.tsrx': inArm(
		'pagination',
		`<section>
				<pagination.root count={3} page={page} onChange={(next: number) => (page = next)}>
					<pagination.item value={1}>
						<pagination.itemtrigger data-testid="page-1">1</pagination.itemtrigger>
					</pagination.item>
					<pagination.item value={2}>
						<pagination.itemtrigger data-testid="page-2">2</pagination.itemtrigger>
					</pagination.item>
					<pagination.forwardtrigger data-testid="forward">Next</pagination.forwardtrigger>
				</pagination.root>
				<output data-testid="page">{page}</output>
			</section>`,
		'let page = state(1);',
	),
	'pages/held.tsrx': heldPage(),
	'pages/held-seen.tsrx': heldPage({
		imports: "import { mark } from '../lib/mark.ts';",
		state: 'let seen = state(0);',
		body: `<p data-testid="seen" onVisible={() => seen++}>{seen}</p>
		<div data-testid="started" attach={mark}></div>`,
	}),
	'pages/start.tsrx': `import type { PageProps } from '@markless/router';
import { Link } from '@markless/router';

export default function Start({ url }: PageProps) @{
	<main>
		<Link href={\`/held\${url.search}\`} prefetch={false}>Go</Link>
	</main>
}
`,
	'pages/ahead/index.tsrx': `import { Link } from '@markless/router';

export default function Ahead() @{
	<main>
		<h1>Ahead</h1>
		<Link href="/ahead/next">Next</Link>
		<button type="button" onClick={() => fetch('/api/save', { method: 'POST' })}>Save</button>
	</main>
}
`,
	'pages/ahead/next.tsrx': `import { Link } from '@markless/router';

export default function Next() @{
	<main>
		<h1>Next</h1>
		<Link href="/ahead">Back</Link>
	</main>
}
`,
	'pages/numbered.tsrx': `import { computed, state } from '@markless/core';
import { pagination } from '@markless/ui';

export default function Numbered() @{
	let page = state(1);
	const places = computed(() => {
		const first = Math.min(Math.max(1, page - 1), 8);
		return [0, 1, 2].map((slot) => ({ slot, value: first + slot }));
	});

	<main>
		<pagination.root count={10} page={page} onChange={(next: number) => (page = next)}>
			<ul>
				@for (const place of places; key place.slot) {
					<li>
						<pagination.item value={place.value}>
							<pagination.itemtrigger data-testid="number">{place.value}</pagination.itemtrigger>
						</pagination.item>
					</li>
				}
			</ul>
			<pagination.forwardtrigger data-testid="forward">Next</pagination.forwardtrigger>
		</pagination.root>
		<output data-testid="page">{page}</output>
	</main>
}
`,
	'pages/choice-wrapped.tsrx': choicePage(true, false),
	'pages/choice-forwarded.tsrx': choicePage(false, true),
	'pages/two-modals.tsrx': `import { element, state } from '@markless/core';
import { modal } from '@markless/ui';

function Panel({ name }: { readonly name: string }) @{
	let isOpen = state(false);
	const heading = element<HTMLSpanElement>();

	<section>
		<button
			type="button"
			data-testid={\`open-\${name}\`}
			onClick={() => {
				isOpen = true;
				heading.dataset.opened = name;
			}}
		>Open {name}</button>
		<modal.root open={isOpen} onChange={(next: boolean) => (isOpen = next)}>
			<modal.content data-testid={\`content-\${name}\`}>
				<modal.title>
					<span el={heading} data-testid={\`heading-\${name}\`}>{name}</span>
				</modal.title>
				<modal.close>Close</modal.close>
			</modal.content>
		</modal.root>
	</section>
}

export default function TwoModals() @{
	<main>
		<Panel name="one" />
		<Panel name="two" />
	</main>
}
`,
	'pages/defaults.tsrx': `import { state } from '@markless/core';

function Label({ text = 'none' }: { readonly text?: string }) @{
	<p data-testid="label">{text}</p>
}

function Line({ item, busy = '' }: { readonly item: string; readonly busy?: string }) @{
	<li data-testid="line">{busy === item ? 'busy' : 'idle'}</li>
}

export default function Defaults() @{
	let busy = state('');
	const items = ['a', 'b'];

	<main>
		<button type="button" onClick={() => (busy = 'a')}>Busy</button>
		<Label text={busy} />
		<ul>
			@for (const item of items; key item) {
				<Line item={item} busy={busy} />
			}
		</ul>
	</main>
}
`,
	'pages/held-modals.tsrx': `import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { modal } from '@markless/ui';

export default function HeldModals({ url }: PageProps) @{
	const items = computed(async () => {
		const response = await fetch(\`\${url.origin}/api/held\${url.search}\`);
		return (await response.json()) as string[];
	});

	<main>
		@try {
			<ul>
				@for (const item of items; key item) {
					<li>
						<modal.root>
							<modal.trigger data-testid="trigger">{item}</modal.trigger>
							<modal.content data-testid="content">
								<modal.title>{item}</modal.title>
							</modal.content>
						</modal.root>
					</li>
				}
			</ul>
		} @pending {
			<p data-testid="pending">Loading</p>
		}
	</main>
}
`,
	'pages/searched.tsrx': searchedPage("url.searchParams.get('gate') ?? ''"),
	'pages/searched-iterated.tsrx': searchedPage("[...url.searchParams].find(([name]) => name === 'gate')?.[1] ?? ''"),
	'pages/searched-plain.tsrx': searchedPage("url.search.slice(6).split('&')[0]"),
	'pages/searched-whole.tsrx': searchedPage("new URL(url).searchParams.get('gate') ?? ''"),
	'pages/painted.tsrx': paintedPage(true),
	'pages/painted-served.tsrx': paintedPage(false),
};

const asyncSeededPage = (seed: string, derived = '') => `import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';

export default function Seeded({ url }: PageProps) @{
	const rows = computed(async () => {
		const response = await fetch(\`\${url.origin}/api/rows\`);
		return (await response.json()) as string[];
	});
	${derived}
	let shown = state(${seed});

	<main>
		<button type="button" onClick={() => (shown = [] as never)}>Clear</button>
		@try {
			<p>{String(shown)}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;

// Two sets of defects that name one file would hide each other's, so writing a file twice fails.
async function writeFiles(root: string, files: Readonly<Record<string, string>>) {
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source, { flag: 'wx' });
	}
}

async function linkPackages(root: string) {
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
}

// An app of its own from `extra`, with the document and config of the shared one.
async function writeApp(extra: Readonly<Record<string, string>>): Promise<string> {
	const own = await realpath(await mkdtemp(join(tmpdir(), 'markless-app-found-defects-own-')));
	const base = ['package.json', 'vite.config.ts', 'document.tsrx'];
	await writeFiles(own, { ...Object.fromEntries(base.map((name) => [name, files[name]!])), ...extra });
	await linkPackages(own);
	return own;
}

async function buildProduction(root: string) {
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		return await buildFixtureOutput({
			root,
			configFile: join(root, 'vite.config.ts'),
			logLevel: 'warn',
		});
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
}

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-app-found-defects-'));
	for (const { fixture } of alsoFound)
		if (fixture) await cp(resolve(import.meta.dirname, '../fixtures', fixture), root, { recursive: true });
	for (const each of [files, ...alsoFound.map((found) => found.files ?? {})]) await writeFiles(root, each);
	await linkPackages(root);
	buildOutput = await buildProduction(root);
	browser = await launchBrowser(chromium);
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close('SIGKILL');
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

async function visit(path: string, run: (page: Page) => Promise<void>) {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const response = await page.goto(path);
		expect(response?.status()).toBe(200);
		await page.waitForLoadState('networkidle');
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

// Starts loading a held page; `release` opens its gate, which `path`'s `gate` query names.
async function openHeld(
	path: string,
	run: (page: Page, release: () => Promise<void>) => Promise<void>,
) {
	const context = await browser.newContext({ baseURL: app.origin });
	const gate = new URL(path, app.origin).searchParams.get('gate');
	const release = async () => {
		await fetch(`${app.origin}/api/release?gate=${gate}`);
	};
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(path, { waitUntil: 'commit' });
		await run(page, release);
		expect(errors).toEqual([]);
	} finally {
		await release();
		await context.close();
	}
}

async function expectHeldDataWorks(page: Page) {
	await expect.poll(() => page.getByTestId('item').allTextContents()).toEqual(['first', 'second']);
	await page.getByTestId('item').first().click();
	await expect.poll(() => page.getByTestId('picks').textContent()).toBe('1');
}

async function showAndToggle(page: Page) {
	await page.getByTestId('show').click();
	const trigger = page.getByTestId('trigger');
	await trigger.click();
	await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
	await expect.poll(() => page.getByTestId('content').isVisible()).toBe(true);
}

test('a list that gains rows after the page wakes draws each new row when the row is a component', async () => {
	await visit('/rows', async (page) => {
		await page.getByRole('button', { name: 'Add' }).click();
		await page.getByRole('button', { name: 'Add' }).click();
		await expect
			.poll(() => page.getByTestId('row').allTextContents())
			.toEqual(['row 1', 'row 2', 'row 3']);
	});
});

test('a list that starts empty draws the component rows added after the page wakes', async () => {
	await visit('/empty-rows', async (page) => {
		await page.getByRole('button', { name: 'Add' }).click();
		await page.getByRole('button', { name: 'Add' }).click();
		await expect.poll(() => page.getByTestId('row').allTextContents()).toEqual(['row 1', 'row 2']);
	});
});

// A part the arm creates with its widget reads the widget's shared() state from the live graph, which holds nothing for that widget yet.
test('an accordion inside an @if arm that first opens in the browser answers its trigger', async () => {
	await visit('/accordion-in-arm', showAndToggle);
});

test('a build whose client runs a second pass with the fresh seed read ships only the scripts that pass lists', async () => {
	const publicDir = join(root, '.output/public');
	const attribution = JSON.parse(
		await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as { readonly chunks: Readonly<Record<string, unknown>> };
	// The router's link bridge files come from the server build, once; every other script is a client build chunk.
	const scripts = (await readdir(publicDir, { recursive: true }))
		.filter((file) => file.startsWith(MARKLESS_BUILD_PREFIX) && /\.js(?:\.gz|\.br)?$/.test(file))
		.map((file) => file.slice(MARKLESS_BUILD_PREFIX.length).replace(/\.(?:gz|br)$/, ''));
	expect(scripts.length).toBeGreaterThan(0);
	expect(scripts.filter((file) => !(file in attribution.chunks))).toEqual([]);
});

test('a part an @if arm opens under a shared() widget already on the page shows the live state, not the first seed', async () => {
	await visit('/picks-around-arm', async (page) => {
		const triggers = page.getByTestId('trigger');
		await triggers.first().click();
		await expect.poll(() => triggers.first().getAttribute('aria-pressed')).toBe('false');
		await page.getByTestId('show').click();
		await expect.poll(() => triggers.count()).toBe(2);
		await expect.poll(() => triggers.nth(1).getAttribute('aria-pressed')).toBe('false');
	});
});

test('a plain shared() widget inside an @if arm that first opens in the browser shows the state its root seeded', async () => {
	await visit('/picks-in-arm', async (page) => {
		await page.getByTestId('show').click();
		const triggers = page.getByTestId('trigger');
		await expect.poll(() => triggers.evaluateAll((all) => all.map((el) => el.getAttribute('aria-pressed')))).toEqual(['true', 'false']);
		await triggers.nth(1).click();
		await expect.poll(() => triggers.nth(1).getAttribute('aria-pressed')).toBe('true');
	});
});

test('a collapsible inside an @if arm that first opens in the browser answers its trigger', async () => {
	await visit('/collapsible-in-arm', showAndToggle);
});

test('a pagination inside an @if arm that first opens in the browser moves its page', async () => {
	await visit('/pagination-in-arm', async (page) => {
		await page.getByTestId('show').click();
		await page.getByTestId('forward').click();
		await expect.poll(() => page.getByTestId('page').textContent()).toBe('2');
		await expect.poll(() => page.getByTestId('page-2').getAttribute('aria-current')).toBe('page');
		await page.getByTestId('page-1').click();
		await expect.poll(() => page.getByTestId('page').textContent()).toBe('1');
	});
});

test('streamed data shows and answers presses when nothing woke the page before it arrived', async () => {
	await openHeld('/held?gate=quiet', async (page, release) => {
		await page.getByTestId('pending').waitFor();
		await release();
		await expectHeldDataWorks(page);
	});
});

test('streamed data shows and answers presses when the page woke to a press before the data arrived', async () => {
	await openHeld('/held?gate=press', async (page, release) => {
		await page.getByTestId('pending').waitFor();
		await page.getByTestId('tap').click();
		await expect.poll(() => page.getByTestId('taps').textContent()).toBe('1');
		await release();
		await expectHeldDataWorks(page);
	});
});

test('streamed data shows and answers presses when an onVisible handler woke the page before the data arrived', async () => {
	await openHeld('/held-seen?gate=seen', async (page, release) => {
		await page.getByTestId('pending').waitFor();
		await expect.poll(() => page.getByTestId('seen').textContent()).toBe('1');
		await release();
		await expectHeldDataWorks(page);
		await expect.poll(() => page.getByTestId('started').getAttribute('data-started')).toBe('yes');
	});
});

test('streamed data shows and answers presses when an in-place navigation woke the page before the data arrived', async () => {
	await openHeld('/start?gate=navigation', async (page, release) => {
		await page.waitForLoadState('networkidle');
		await page.getByRole('link', { name: 'Go' }).click();
		await page.getByTestId('pending').waitFor();
		await page.getByTestId('tap').click();
		await expect.poll(() => page.getByTestId('taps').textContent()).toBe('1');
		await release();
		await expectHeldDataWorks(page);
	});
});

test('a page the router fetched ahead is not fetched again on the next visit', async () => {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const isNext = (url: string) => new URL(url).pathname.endsWith('/ahead/next');
		const fetched: string[] = [];
		page.on('request', (request) => {
			if (isNext(request.url())) fetched.push(request.url());
		});
		const ahead = page.waitForRequest((request) => isNext(request.url()));
		await page.goto('/ahead');
		await page.getByRole('link', { name: 'Next' }).hover();
		await ahead;
		await page.waitForLoadState('networkidle');
		await page.getByRole('link', { name: 'Next' }).click();
		await page.getByRole('heading', { name: 'Next' }).waitFor();
		await page.getByRole('link', { name: 'Back' }).click();
		await page.getByRole('heading', { name: 'Ahead' }).waitFor();
		await page.waitForLoadState('networkidle');
		await page.getByRole('link', { name: 'Next' }).click();
		await page.getByRole('heading', { name: 'Next' }).waitFor();
		await page.waitForLoadState('networkidle');
		expect(fetched, fetched.join('\n')).toHaveLength(1);
	} finally {
		await context.close();
	}
});

test('a page the router fetched ahead is fetched again on the next visit after the visitor saved', async () => {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const isNext = (url: string) => new URL(url).pathname.endsWith('/ahead/next');
		const fetched: string[] = [];
		page.on('request', (request) => {
			if (isNext(request.url())) fetched.push(request.url());
		});
		const ahead = page.waitForRequest((request) => isNext(request.url()));
		await page.goto('/ahead');
		await page.getByRole('link', { name: 'Next' }).hover();
		await ahead;
		await page.waitForLoadState('networkidle');
		await page.getByRole('link', { name: 'Next' }).click();
		await page.getByRole('heading', { name: 'Next' }).waitFor();
		await page.getByRole('link', { name: 'Back' }).click();
		await page.getByRole('heading', { name: 'Ahead' }).waitFor();
		await page.waitForLoadState('networkidle');
		const saved = page.waitForResponse((response) => response.url().endsWith('/api/save'));
		await page.getByRole('button', { name: 'Save' }).click();
		await saved;
		await page.waitForLoadState('networkidle');
		await page.getByRole('link', { name: 'Next' }).click();
		await page.getByRole('heading', { name: 'Next' }).waitFor();
		await page.waitForLoadState('networkidle');
		expect(fetched, fetched.join('\n')).toHaveLength(2);
	} finally {
		await context.close();
	}
});

test('numbered pagination items follow their value as the current page moves', async () => {
	await visit('/numbered', async (page) => {
		await page.getByTestId('forward').click();
		await page.getByTestId('forward').click();
		await expect.poll(() => page.getByTestId('page').textContent()).toBe('3');
		await expect.poll(() => page.getByTestId('number').allTextContents()).toEqual(['2', '3', '4']);
		await expect
			.poll(() => page.getByTestId('number').nth(1).getAttribute('aria-current'))
			.toBe('page');
		await page.getByTestId('number').nth(2).click();
		await expect.poll(() => page.getByTestId('page').textContent()).toBe('4');
	});
});

async function expectChoiceKept(page: Page) {
	await expect.poll(() => page.getByTestId('trigger').textContent()).toBe('Banana');
	await expect.poll(() => page.locator('select[name="fruit"]').inputValue()).toBe('banana');
	await page.getByTestId('trigger').click();
	await page.getByTestId('cherry').click();
	await expect.poll(() => page.getByTestId('fruit').textContent()).toBe('cherry');
	await expect.poll(() => page.getByTestId('trigger').textContent()).toBe('Cherry');
	await expect.poll(() => page.locator('select[name="fruit"]').inputValue()).toBe('cherry');
	await expect.poll(() => page.getByTestId('cherry').getAttribute('aria-selected')).toBe('true');
}

test('a select passed through a stateful component as children keeps the value its state holds', async () => {
	await visit('/choice-wrapped', expectChoiceKept);
});

test('a select whose component hands its own onChange prop straight to the select keeps the chosen value', async () => {
	await visit('/choice-forwarded', expectChoiceKept);
});

test('two instances of a component holding a modal and an element handle each reach their own', async () => {
	await visit('/two-modals', async (page) => {
		await page.getByTestId('open-two').click();
		await expect.poll(() => page.getByTestId('heading-two').getAttribute('data-opened')).toBe('two');
		expect(await page.getByTestId('heading-one').getAttribute('data-opened')).toBeNull();
		// With no backdrop the family leaves showing a closed dialog to the page's CSS, so its open mark is what says it opened.
		await expect.poll(() => page.getByTestId('content-two').getAttribute('ui-open')).toBe('');
		expect(await page.getByTestId('content-one').getAttribute('ui-open')).toBeNull();
		expect(await page.getByTestId('content-one').getAttribute('ui-closed')).toBe('');
	});
});

test('a prop with a default value follows the parent state it is given', async () => {
	await visit('/defaults', async (page) => {
		await page.getByRole('button', { name: 'Busy' }).click();
		await expect.poll(() => page.getByTestId('label').textContent()).toBe('a');
	});
});

test('a prop with a default value in a list row follows the parent state it is given', async () => {
	await visit('/defaults', async (page) => {
		await page.getByRole('button', { name: 'Busy' }).click();
		await expect.poll(() => page.getByTestId('line').allTextContents()).toEqual(['busy', 'idle']);
	});
});

test('a modal inside a streamed @try arm opens', async () => {
	await openHeld('/held-modals?gate=modals', async (page, release) => {
		await page.getByTestId('pending').waitFor();
		await release();
		await page.waitForLoadState('networkidle');
		const trigger = page.getByTestId('trigger').first();
		await trigger.click();
		await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
		await expect.poll(() => page.getByTestId('content').first().isVisible()).toBe(true);
	});
});

test('an attach that loads its code on demand runs with its prop on a served page', async () => {
	await visit('/painted-served', async (page) => {
		await expect.poll(() => page.getByTestId('canvas').textContent()).toBe('painted blue');
	});
});

test('an attach that loads its code on demand runs with its prop inside an @if arm that first opens in the browser', async () => {
	await visit('/painted', async (page) => {
		await page.getByTestId('open').click();
		await expect.poll(() => page.getByTestId('canvas').textContent()).toBe('painted blue');
	});
});

const searchedItems = (page: Page) => page.getByTestId('item').allTextContents();

// The streamed answer's key holds what the computed read, here a URLSearchParams the payload cannot carry.
test('streamed data whose async computed reads url.searchParams arrives', async () => {
	await openHeld('/searched?gate=searched', async (page, release) => {
		await page.getByTestId('pending').waitFor();
		await release();
		await expect.poll(() => searchedItems(page)).toEqual(['first searched', 'second searched']);
	});
});

test('streamed data keyed on the url read by iterating its query, on the whole url, or on a string, arrives', async () => {
	for (const name of ['searched-iterated', 'searched-whole', 'searched-plain'])
		await openHeld(`/${name}?gate=${name}`, async (page, release) => {
			await page.getByTestId('pending').waitFor();
			await release();
			await expect.poll(() => searchedItems(page)).toEqual([`first ${name}`, `second ${name}`]);
		});
});

const askedFor = async (gate: string) => (await fetch(`${app.origin}/api/held-count?gate=${gate}`)).json();

// With no page fetched ahead, an in-place navigation asks the server for the new page, which runs the data again whatever
// the key holds, so a query param the data does not read asks once more for a URLSearchParams in the key as for a string.
test('a streamed answer keyed on url.searchParams follows the query in place as one keyed on a string does', async () => {
	const unrelatedAsks: Record<string, number> = {};
	for (const name of ['searched', 'searched-plain'])
		await openHeld(`/${name}?gate=${name}-moved`, async (page, release) => {
			const next = `${name}-next`;
			await release();
			await expect.poll(() => searchedItems(page)).toEqual([`first ${name}-moved`, `second ${name}-moved`]);
			await page.evaluate(() => ((window as { stayed?: boolean }).stayed = true));
			await fetch(`${app.origin}/api/release?gate=${next}`);
			await page.getByTestId('next').click();
			await expect.poll(() => searchedItems(page)).toEqual([`first ${next}`, `second ${next}`]);
			const before = await askedFor(next);
			await page.getByTestId('unrelated').click();
			await expect.poll(() => new URL(page.url()).searchParams.get('sort')).toBe('new');
			await expect.poll(() => askedFor(next)).toBeGreaterThan(before);
			unrelatedAsks[name] = (await askedFor(next)) - before;
			expect(await page.evaluate(() => (window as { stayed?: boolean }).stayed)).toBe(true);
		});
	expect(unrelatedAsks.searched).toBe(unrelatedAsks['searched-plain']);
});

for (const found of alsoFound)
	found.tests({
		origin: () => app.origin,
		browser: () => browser,
		buildOutput: () => buildOutput,
		writeApp,
		visit,
	});

// The specs do not say what such a state holds before the value arrives, so the build refuses it by name.
test.each([
	['an async computed', '[...rows]', ''],
	['a sync computed over an async computed', 'count', 'const count = computed(() => rows.length);'],
])(
	'a state() starting from %s fails the build by name, not with an internal error or a failing page',
	async (_shape, seed, derived) => {
		const seeded = await writeApp({ 'pages/seeded.tsrx': asyncSeededPage(seed, derived) });
		try {
			const inOneProcess = process.env.MARKLESS_CLIENT_BUILD_PROCESS;
			// One process puts the compiler's error in the thrown message.
			process.env.MARKLESS_CLIENT_BUILD_PROCESS = '0';
			const failed = await buildProduction(seeded)
				.then(
					() => undefined,
					(error: FixtureBuildError) => error,
				)
				.finally(() => {
					if (inOneProcess === undefined) delete process.env.MARKLESS_CLIENT_BUILD_PROCESS;
					else process.env.MARKLESS_CLIENT_BUILD_PROCESS = inOneProcess;
				});
			const printed = [failed?.message, ...(failed?.errors ?? []).map((error) => error.message)].join('\n');
			expect(printed).toContain('MARKLESS_STATE_INITIAL_ASYNC_VALUE');
			expect(printed).toContain('state "shown"');
			expect(printed).not.toContain('MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE');
		} finally {
			await rm(seeded, { recursive: true, force: true });
		}
	},
	240_000,
);
