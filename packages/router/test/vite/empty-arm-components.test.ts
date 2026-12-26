import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An @empty arm holding an icon, a component, an @if or a @for renders and works like any other arm.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let server: BuiltServer;
let browser: Browser;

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

const lists = [
	{ id: 'keyed-empty', keyed: true, rows: false },
	{ id: 'keyed-rows', keyed: true, rows: true },
	{ id: 'position-empty', keyed: false, rows: false },
	{ id: 'position-rows', keyed: false, rows: true },
] as const;

type Case = {
	readonly imports: string;
	readonly before?: string;
	readonly state?: (index: number) => string;
	readonly empty: (index: number) => string;
};

const cases: Record<string, Case> = {
	icon: {
		imports: `import { lucide } from '@markless/ui';`,
		empty: () => `<li class="empty">
					<span class="empty-icon"><lucide.inbox aria-hidden="true" /></span>
					<p>No quotes yet.</p>
				</li>`,
	},
	counter: {
		imports: '',
		before: `function Counter({ label }: { readonly label: string }) @{
	let clicks = state(0);

	<button type="button" data-testid="counter" onClick={() => clicks++}>{label} {clicks}</button>
}
`,
		empty: () => `<li class="empty"><Counter label="Clicked" /></li>`,
	},
	branch: {
		imports: '',
		state: (index) => `let hint${index} = state(false);`,
		empty: (index) => `<li class="empty">
					<button type="button" data-testid="hint" onClick={() => (hint${index} = !hint${index})}>Hint</button>
					@if (hint${index}) {
						<p data-testid="said">Add a quote above.</p>
					} @else {
						<p data-testid="said">Nothing here.</p>
					}
				</li>`,
	},
	nested: {
		imports: '',
		state: (index) => `let tips${index} = state<string[]>([]);`,
		empty: (index) => `<li class="empty">
					<button type="button" data-testid="tip" onClick={() => (tips${index} = [...tips${index}, 'tip ' + tips${index}.length])}>Tip</button>
					<ol>
						@for (const tip of tips${index}; key tip) {
							<li data-testid="tip-row">{tip}</li>
						}
					</ol>
				</li>`,
	},
};

function page(name: string, entry: Case): string {
	const body = lists
		.map((list, index) => {
			const loop = list.keyed
				? `@for (const quote of quotes${index}; key quote)`
				: `@for (const quote of quotes${index}; index position; key position)`;
			return `		<section data-testid="${list.id}">
			<button type="button" data-testid="add" onClick={() => (quotes${index} = [...quotes${index}, 'quote ' + quotes${index}.length])}>Add</button>
			<button type="button" data-testid="clear" onClick={() => (quotes${index} = [])}>Clear</button>
			<ul>
				${loop} {
					<li data-testid="row">{quote}</li>
				} @empty {
				${entry.empty(index)}
				}
			</ul>
		</section>`;
		})
		.join('\n');
	const states = lists
		.map(
			(list, index) =>
				`	let quotes${index} = state<string[]>(${list.rows ? "['quote 0']" : '[]'});\n${entry.state ? `	${entry.state(index)}\n` : ''}`,
		)
		.join('');
	return `import { state } from '@markless/core';
${entry.imports}

${entry.before ?? ''}
export default function ${name[0]!.toUpperCase()}${name.slice(1)}Page() @{
${states}
	<main>
${body}
	</main>
}
`;
}

// Rows that are a whole @if arm, with their @empty arm, and a list inside an element of an @if arm.
const armPages: Record<string, string> = {
	'pages/arm.tsui': `import { state } from '@markless/core';

export default function ArmPage() @{
	let crew = state<string[]>([]);
	let compact = state(false);

	<main>
		<button type="button" data-testid="add" onClick={() => (crew = [...crew, 'Ana'])}>Add</button>
		<button type="button" data-testid="clear" onClick={() => (crew = [])}>Clear</button>
		<button type="button" data-testid="toggle" onClick={() => (compact = !compact)}>Toggle</button>
		<ul>
			@if (compact) {
				@for (const member of crew; key member) {
					<li data-testid="row">{member}</li>
				}
			} @else {
				@for (const member of crew; key member) {
					<li data-testid="row"><b>{member}</b></li>
				} @empty {
					<li class="empty">Nobody</li>
				}
			}
		</ul>
	</main>
}
`,
	'pages/wrapped.tsui': `import { state } from '@markless/core';

function Counter() @{
	let clicks = state(0);

	<button type="button" data-testid="counter" onClick={() => clicks++}>Clicked {clicks}</button>
}

export default function WrappedPage() @{
	let crew = state<string[]>([]);
	let open = state(true);

	<main>
		<button type="button" data-testid="add" onClick={() => (crew = [...crew, 'Ana'])}>Add</button>
		<button type="button" data-testid="clear" onClick={() => (crew = [])}>Clear</button>
		<button type="button" data-testid="toggle" onClick={() => (open = !open)}>Toggle</button>
		@if (open) {
			<ul>
				@for (const member of crew; key member) {
					<li data-testid="row">{member}</li>
				} @empty {
					<li class="empty"><Counter /></li>
				}
			</ul>
		} @else {
			<p data-testid="closed">Closed</p>
		}
	</main>
}
`,
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-empty-arm-components-'));
	const files: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';

export default { plugins: [ui(), markless(), router()] };
`,
		'document.tsui': document,
		...Object.fromEntries(
			Object.entries(cases).map(([name, entry]) => [`pages/${name}.tsui`, page(name, entry)]),
		),
		...armPages,
	};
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
}, 240_000);

afterAll(async () => {
	await server?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

async function visit(path: string, run: (page: Page) => Promise<void>) {
	const context = await browser.newContext({ baseURL: server.origin });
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

const checks: Record<string, (section: Locator) => Promise<void>> = {
	icon: async (section) => {
		await expect.poll(() => section.locator('.empty-icon svg').count()).toBe(1);
		await expect.poll(() => section.locator('.empty p').textContent()).toBe('No quotes yet.');
	},
	counter: async (section) => {
		const counter = section.getByTestId('counter');
		await expect.poll(() => counter.textContent()).toBe('Clicked 0');
		await counter.click();
		await expect.poll(() => counter.textContent()).toBe('Clicked 1');
	},
	branch: async (section) => {
		const said = section.getByTestId('said');
		const before = await said.textContent();
		await section.getByTestId('hint').click();
		await expect
			.poll(() => said.textContent())
			.toBe(before === 'Nothing here.' ? 'Add a quote above.' : 'Nothing here.');
	},
	nested: async (section) => {
		const tips = section.getByTestId('tip-row');
		const count = await tips.count();
		await section.getByTestId('tip').click();
		await expect.poll(() => tips.count()).toBe(count + 1);
		await expect.poll(() => tips.last().textContent()).toBe(`tip ${count}`);
	},
};

describe.each(Object.keys(cases))('an @empty arm holding %s', (name) => {
	test.each(lists)('$id: rendered, resumed, and shown again after rows come and go', async (list) => {
		await visit(`/${name}`, async (page) => {
			const section = page.getByTestId(list.id);
			const rows = () => section.getByTestId('row').allTextContents();
			const emptyCount = () => section.locator('.empty').count();
			if (list.rows) {
				expect(await emptyCount()).toBe(0);
				await section.getByTestId('clear').click();
			}
			await expect.poll(emptyCount).toBe(1);
			await checks[name]!(section);
			for (let round = 0; round < 2; round++) {
				await section.getByTestId('add').click();
				await expect.poll(rows).toEqual(['quote 0']);
				await expect.poll(emptyCount).toBe(0);
				await section.getByTestId('clear').click();
				await expect.poll(rows).toEqual([]);
				await expect.poll(emptyCount).toBe(1);
				await checks[name]!(section);
			}
		});
	});
});

test('rows that are a whole @if arm keep their @empty arm and follow the arm shown', async () => {
	await visit('/arm', async (page) => {
		const rows = () => page.getByTestId('row').allTextContents();
		const empty = () => page.locator('.empty').count();
		await expect.poll(empty).toBe(1);
		await page.getByTestId('add').click();
		await expect.poll(rows).toEqual(['Ana']);
		await expect.poll(empty).toBe(0);
		await page.getByTestId('toggle').click();
		await expect.poll(() => page.locator('li b').count()).toBe(0);
		await expect.poll(rows).toEqual(['Ana']);
		await page.getByTestId('clear').click();
		await expect.poll(rows).toEqual([]);
		await page.getByTestId('toggle').click();
		await expect.poll(empty).toBe(1);
		await page.getByTestId('add').click();
		await expect.poll(() => page.locator('li b').allTextContents()).toEqual(['Ana']);
		await expect.poll(empty).toBe(0);
	});
});

test('a list inside an element of an @if arm has an @empty arm that holds a component, shown again with its arm', async () => {
	await visit('/wrapped', async (page) => {
		const rows = () => page.getByTestId('row').allTextContents();
		const counter = page.getByTestId('counter');
		await counter.click();
		await expect.poll(() => counter.textContent()).toBe('Clicked 1');
		await page.getByTestId('add').click();
		await expect.poll(rows).toEqual(['Ana']);
		await expect.poll(() => counter.count()).toBe(0);
		await page.getByTestId('toggle').click();
		await expect.poll(() => page.getByTestId('closed').count()).toBe(1);
		await page.getByTestId('clear').click();
		await page.getByTestId('toggle').click();
		await expect.poll(rows).toEqual([]);
		await expect.poll(() => counter.textContent()).toBe('Clicked 0');
		await counter.click();
		await expect.poll(() => counter.textContent()).toBe('Clicked 1');
		await page.getByTestId('add').click();
		await expect.poll(rows).toEqual(['Ana']);
	});
});
