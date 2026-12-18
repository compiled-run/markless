import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, test, vi, type ExpectStatic } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Each optional runtime piece works on a page reached in place, whatever pages the tab woke before it.
// One page per piece; a prime count of pages lets the tours below cover every ordered pair of neighbours.

vi.setConfig({ testTimeout: 180_000 });

type Feature = {
	readonly page: string;
	readonly imports?: string;
	readonly before?: string;
	readonly body: string;
	readonly exercise: (page: Page, expect: ExpectStatic) => Promise<void>;
};

const texts = (page: Page, selector: string) => page.locator(selector).allTextContents();
const count = async (page: Page, selector: string) =>
	Number(await page.locator(selector).textContent());

const features: readonly Feature[] = [
	{
		page: 'plain',
		body: `let clicks = state(0);
	<output data-clicks>{clicks}</output>
	<button onClick={() => (clicks = clicks + 1)}>Click</button>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Click' }).click();
			await expect.poll(() => count(page, '[data-clicks]')).toBe(1);
		},
	},
	{
		page: 'row-branches',
		body: `let tasks = state([{ id: 1, done: false }]);
	<button onClick={() => (tasks = [...tasks, { id: tasks.length + 1, done: tasks.length % 2 === 1 }])}>Add task</button>
	<ul data-tasks>
		@for (const task of tasks; key task.id) {
			<li>
				{task.id}
				@if (task.done) {
					<em>done</em>
				} @else {
					<b>open</b>
				}
			</li>
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Add task' }).click();
			await page.getByRole('button', { name: 'Add task' }).click();
			await expect
				.poll(() => texts(page, '[data-tasks] li'))
				.toEqual(['1open', '2done', '3open']);
		},
	},
	{
		page: 'live-empty',
		body: `let names = state<string[]>([]);
	let tries = state(0);
	<button onClick={() => (tries = tries + 1)}>Try</button>
	<button onClick={() => (names = [...names, 'n' + names.length])}>Add name</button>
	<button onClick={() => (names = [])}>Clear</button>
	<ul data-names>
		@for (const name of names; key name) {
			<li>{name}</li>
		} @empty {
			<li>Tried {tries}</li>
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Try' }).click();
			await expect.poll(() => texts(page, '[data-names] li')).toEqual(['Tried 1']);
			await page.getByRole('button', { name: 'Add name' }).click();
			await expect.poll(() => texts(page, '[data-names] li')).toEqual(['n0']);
			await page.getByRole('button', { name: 'Clear' }).click();
			await page.getByRole('button', { name: 'Try' }).click();
			await expect.poll(() => texts(page, '[data-names] li')).toEqual(['Tried 2']);
		},
	},
	{
		page: 'leaving-rows',
		body: `let items = state(['first', 'second']);
	<button onClick={() => (items = items.slice(1))}>Drop</button>
	<ul data-leaving>
		@for (const item of items; key item) {
			<li onBeforeRemove={(row) => row.ownerDocument.documentElement.setAttribute('data-left', row.textContent ?? '')}>{item}</li>
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.evaluate(() => document.documentElement.removeAttribute('data-left'));
			await page.getByRole('button', { name: 'Drop' }).click();
			await expect
				.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-left')))
				.toBe('first');
			await expect.poll(() => texts(page, '[data-leaving] li')).toEqual(['second']);
		},
	},
	{
		page: 'form-in-arm',
		imports: `import { computed } from '@markless/core';
import { loadNotes } from '../src/notes.ts';`,
		body: `const notes = computed(async () => await loadNotes());
	@try {
		<section>
			@if (notes.length >= 0) {
				<form method="post" action="/api/notes">
					<input name="title" aria-label="Note title" />
					<button type="submit">Add note</button>
				</form>
			}
			<output data-notes>{notes.join(', ')}</output>
		</section>
	} @catch (error) {
		<p>failed</p>
	}`,
		exercise: async (page, expect) => {
			const title = `note ${Math.random().toString(36).slice(2)}`;
			await page.evaluate(() => ((window as unknown as { __stayed?: true }).__stayed = true));
			await page.getByLabel('Note title').fill(title);
			await page.getByRole('button', { name: 'Add note' }).click();
			await expect
				.poll(async () => (await page.locator('[data-notes]').textContent())?.split(', '))
				.toContain(title);
			expect(
				await page.evaluate(() => (window as unknown as { __stayed?: true }).__stayed),
			).toBe(true);
		},
	},
	{
		page: 'async-arm',
		imports: `import { computed } from '@markless/core';
import { later } from '../src/notes.ts';`,
		body: `let rounds = state(1);
	const value = computed(async () => await later(rounds * 10));
	<button onClick={() => (rounds = rounds + 1)}>Again</button>
	@try {
		<output data-value>{value}</output>
	} @pending {
		<p>loading</p>
	}`,
		exercise: async (page, expect) => {
			await expect.poll(() => count(page, '[data-value]')).toBe(10);
			await page.getByRole('button', { name: 'Again' }).click();
			await expect.poll(() => count(page, '[data-value]')).toBe(20);
		},
	},
	{
		page: 'attach-in-arm',
		body: `let open = state(false);
	<button onClick={() => (open = !open)}>Show</button>
	@if (open) {
		<span data-attach attach={(element) => element.setAttribute('data-attached', 'yes')}>shown</span>
	}`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Show' }).click();
			await expect
				.poll(() => page.locator('[data-attach]').getAttribute('data-attached'))
				.toBe('yes');
		},
	},
	{
		page: 'row-attach',
		body: `let items = state(['a']);
	<button onClick={() => (items = [...items, 'r' + items.length])}>Add row</button>
	<ul data-row-attach>
		@for (const item of items; key item) {
			<li attach={(element) => element.setAttribute('data-attached', 'yes')}>{item}</li>
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Add row' }).click();
			await expect
				.poll(() =>
					page
						.locator('[data-row-attach] li')
						.evaluateAll((rows) =>
							rows.map((row) => row.getAttribute('data-attached')),
						),
				)
				.toEqual(['yes', 'yes']);
		},
	},
	{
		page: 'nested-rows',
		body: `let groups = state([{ id: 1, items: ['x'] }, { id: 2, items: ['y'] }]);
	<button onClick={() => (groups = groups.map((group) => (group.id === 1 ? { ...group, items: [...group.items, 'x' + group.items.length] } : group)))}>Add inner</button>
	<ul data-groups>
		@for (const group of groups; key group.id) {
			<li>
				<ol>
					@for (const item of group.items; key item) {
						<li data-inner>{item}</li>
					}
				</ol>
			</li>
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Add inner' }).click();
			await expect.poll(() => texts(page, '[data-inner]')).toEqual(['x', 'x1', 'y']);
		},
	},
	{
		page: 'nested-collection',
		body: `let groups = state([{ id: 1, items: ['x', ''] }, { id: 2, items: ['y'] }]);
	<button onClick={() => (groups = groups.map((group) => (group.id === 2 ? { ...group, items: [...group.items, 'y' + group.items.length] } : group)))}>Grow second</button>
	<ul data-filtered>
		@for (const group of groups; key group.id) {
			<li>
				<ol>
					@for (const item of group.items.filter((each) => each.length > 0); key item) {
						<li data-kept>{item}</li>
					}
				</ol>
			</li>
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Grow second' }).click();
			await expect.poll(() => texts(page, '[data-kept]')).toEqual(['x', 'y', 'y1']);
		},
	},
	{
		page: 'component-rows',
		before: `function Card({ label }: { readonly label: string }) @{
	<li data-card>{label}</li>
}
`,
		body: `let labels = state(['one']);
	<button onClick={() => (labels = [...labels, 'card ' + labels.length])}>Add card</button>
	<ul>
		@for (const label of labels; key label) {
			<Card label={label} />
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Add card' }).click();
			await expect.poll(() => texts(page, '[data-card]')).toEqual(['one', 'card 1']);
		},
	},
	{
		page: 'overlay',
		body: `let open = state(false);
	<button onClick={() => (open = true)}>Open panel</button>
	<div data-panel overlay hidden={!open} onDismiss={() => (open = false)}>
		<p>panel</p>
	</div>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Open panel' }).click();
			await expect
				.poll(() =>
					page.locator('[data-panel]').evaluate((panel) => (panel as HTMLElement).hidden),
				)
				.toBe(false);
			await page.keyboard.press('Escape');
			await expect
				.poll(() =>
					page.locator('[data-panel]').evaluate((panel) => (panel as HTMLElement).hidden),
				)
				.toBe(true);
		},
	},
	{
		page: 'storage',
		imports: `import { storage } from '@markless/core';`,
		before: `let mode = storage('matrix-mode', 'off');
`,
		body: `<output data-mode>{mode}</output>
	<button onClick={() => (mode = mode === 'off' ? 'on' : 'off')}>Switch</button>`,
		exercise: async (page, expect) => {
			const before = await page.locator('[data-mode]').textContent();
			await page.getByRole('button', { name: 'Switch' }).click();
			await expect
				.poll(() => page.locator('[data-mode]').textContent())
				.toBe(before === 'off' ? 'on' : 'off');
		},
	},
	{
		page: 'shared',
		imports: `import { tally } from '../src/tally.tsrx';`,
		body: `const counter = tally();
	<output data-tally>{counter.count}</output>
	<button onClick={() => counter.add()}>Tally</button>`,
		exercise: async (page, expect) => {
			const before = await count(page, '[data-tally]');
			await page.getByRole('button', { name: 'Tally' }).click();
			await expect.poll(() => count(page, '[data-tally]')).toBe(before + 1);
		},
	},
	{
		page: 'idle',
		body: `let ready = state(false);
	<aside onIdle={() => (ready = true)}>idle</aside>
	@if (ready) {
		<p data-ready>ready</p>
	}`,
		exercise: async (page) => {
			await page.locator('[data-ready]').waitFor();
		},
	},
	{
		page: 'document-key',
		before: `function Part({ children, ...rest }: { readonly children?: unknown; readonly onDocumentKeyDown?: (event: KeyboardEvent) => void }) @{
	<section {...rest}>{children}</section>
}
`,
		body: `let presses = state(0);
	let passed = state(0);
	<output data-presses onDocumentKeyDown={(event) => { if (event.key === 'k') presses = presses + 1; }}>{presses}</output>
	<Part onDocumentKeyDown={(event: KeyboardEvent) => { if (event.key === 'k') passed = passed + 1; }}><output data-passed>{passed}</output></Part>`,
		exercise: async (page, expect) => {
			await page.keyboard.press('k');
			await expect.poll(() => count(page, '[data-presses]')).toBe(1);
			await expect.poll(() => count(page, '[data-passed]')).toBe(1);
		},
	},
	{
		page: 'derived-rows',
		imports: `import { computed } from '@markless/core';`,
		body: `let numbers = state([1, 2]);
	const even = computed(() => numbers.filter((number) => number % 2 === 0));
	<button onClick={() => (numbers = [...numbers, numbers.length + 1])}>Add number</button>
	<ul data-even>
		@for (const number of even; key number) {
			<li>{number}</li>
		}
	</ul>`,
		exercise: async (page, expect) => {
			await page.getByRole('button', { name: 'Add number' }).click();
			await page.getByRole('button', { name: 'Add number' }).click();
			await expect.poll(() => texts(page, '[data-even] li')).toEqual(['2', '4']);
		},
	},
];

const nav = features
	.map((feature) => `<a data-to={'${feature.page}'} href="/${feature.page}">${feature.page}</a>`)
	.join('\n\t\t');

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
	'src/notes.ts': `const store = globalThis as typeof globalThis & { __matrixNotes?: string[] };

export function notesOnServer(): string[] {
	return (store.__matrixNotes ??= ['first']);
}

export async function loadNotes(): Promise<string[]> {
	if (typeof window === 'undefined') return [...notesOnServer()];
	const response = await fetch('/api/notes', { cache: 'no-store' });
	return (await response.json()) as string[];
}

export async function later<T>(value: T): Promise<T> {
	await new Promise((done) => setTimeout(done, 10));
	return value;
}
`,
	'src/tally.tsrx': `import { shared, state } from '@markless/core';

export const tally = shared(() => {
	const counter = state({ count: 0 });
	return {
		...counter,
		add() {
			counter.count = counter.count + 1;
		},
	};
});
`,
	'api/notes.ts': `import { notesOnServer } from '../src/notes.ts';

export default function notes(): Response {
	return Response.json(notesOnServer(), { headers: { 'cache-control': 'no-store' } });
}
`,
	'api/notes.post.ts': `import type { EndpointHttpContext } from '@markless/router';
import { notesOnServer } from '../src/notes.ts';

export default async function addNote({ request, url }: EndpointHttpContext): Promise<Response> {
	const form = await request.formData();
	notesOnServer().push(String(form.get('title') ?? ''));
	const referer = request.headers.get('referer');
	const back = referer && new URL(referer).origin === url.origin ? new URL(referer).pathname : '/';
	return new Response(null, { status: 303, headers: { location: back } });
}
`,
	'pages/index.tsrx': `export default function Index() @{
	<main data-page="index">
		${nav}
	</main>
}
`,
};
const declares = (line: string) => /^\t?(let|const) /.test(line);
const statements = (body: string) =>
	body
		.split('\n')
		.filter(declares)
		.map((line) => line.trim());
const markup = (body: string) =>
	body
		.split('\n')
		.filter((line) => !declares(line))
		.map((line) => line.replace(/^\t/, ''));
for (const feature of features)
	files[`pages/${feature.page}.tsrx`] = `import { state } from '@markless/core';
${feature.imports ?? ''}

${feature.before ?? ''}export default function Page() @{
	${statements(feature.body).join('\n\t')}

	<main data-page="${feature.page}">
		<nav>
			${nav}
		</nav>
		${markup(feature.body).join('\n\t')}
	</main>
}
`;

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let server: BuiltServer;
let browser: Browser;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-features-nav-'));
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
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 300_000);

afterAll(async () => {
	await server?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

// Stride d from page d visits every page once; the pairs it walks are (x, x + d). The strides together walk every ordered pair,
// and every page starts a tab, so each one is the first page a tab woke in at least one tour.
const size = features.length;
const tours = Array.from({ length: size }, (_, start) => {
	const stride = start === 0 ? 1 : start;
	return Array.from({ length: size }, (_, step) => features[(start + step * stride) % size]!);
});

async function exercise(
	page: Page,
	expect: ExpectStatic,
	feature: Feature,
	how: string,
	trail: string[],
) {
	trail.push(`${how} ${feature.page}`);
	await page.locator(`main[data-page="${feature.page}"]`).waitFor();
	await page.waitForLoadState('networkidle');
	await feature.exercise(page, expect);
	await expect.poll(() => page.locator('[aria-busy="true"]').count()).toBe(0);
}

describe.concurrent('each piece works on arrival, in a tab that woke other pieces first', () => {
	test('the matrix has a prime number of pages, so the tours walk every ordered pair', ({
		expect,
	}) => {
		expect(Array.from({ length: size - 2 }, (_, at) => size % (at + 2)).every(Boolean)).toBe(
			true,
		);
	});

	for (const tour of tours)
		test(`starting at ${tour[0]!.page}, then ${tour[1]!.page}`, async ({ expect }) => {
			const context = await browser.newContext({ baseURL: server.origin });
			const trail: string[] = [];
			const errors: string[] = [];
			try {
				const page = await context.newPage();
				page.on('pageerror', (error) => errors.push(`${trail.at(-1)}: ${error.message}`));
				await page.goto(`/${tour[0]!.page}`);
				await exercise(page, expect, tour[0]!, 'load', trail);
				for (const feature of tour.slice(1)) {
					await page.locator(`[data-to="${feature.page}"]`).click();
					await exercise(page, expect, feature, 'link to', trail);
				}
				await page.goBack();
				await exercise(page, expect, tour.at(-2)!, 'Back to', trail);
				await page.goForward();
				await exercise(page, expect, tour.at(-1)!, 'Forward to', trail);
				await page.locator(`[data-to="${tour[0]!.page}"]`).click();
				await exercise(page, expect, tour[0]!, 'link again to', trail);
			} catch (error) {
				throw new Error(
					`after ${trail.join(' > ')}\npage errors: ${JSON.stringify(errors)}`,
					{ cause: error },
				);
			} finally {
				await context.close();
			}
			expect(errors).toEqual([]);
		});
});
