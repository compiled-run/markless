import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A keyed row holding @if or @switch builds on a page reached in place from a page whose list has only an @empty arm.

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
	'src/entries.ts': `export type Entry = { readonly id: number; readonly kind: 'note' | 'alert'; readonly text: string };

export async function loadEntries(count: number): Promise<Entry[]> {
	await new Promise((done) => setTimeout(done, 10));
	return Array.from({ length: count }, (_, at) => ({
		id: at + 1,
		kind: at % 2 === 0 ? 'note' : 'alert',
		text: 'entry ' + (at + 1),
	}));
}
`,
	'pages/index.tsrx': `import { state } from '@markless/core';

export default function Start() @{
	let names = state<string[]>([]);

	<main data-page="start">
		<a data-to-entries href="/entries">entries</a>
		<a data-to-middle href="/middle">middle</a>
		<button onClick={() => (names = [...names, 'x' + names.length])}>Name</button>
		<ul>
			@for (const name of names; key name) {
				<li>{name}</li>
			} @empty {
				<li>No names, {names.length}</li>
			}
		</ul>
	</main>
}
`,
	'pages/throws.tsrx': `import { computed, state } from '@markless/core';
import { loadEntries } from '../src/entries.ts';

function label(id: number): string {
	if (id > 2) throw new Error('no label for ' + id);
	return 'label ' + id;
}

export default function Throws() @{
	let rounds = state(1);
	const asked = computed(async () => await loadEntries(rounds));

	<main data-page="throws">
		<button onClick={() => (rounds = rounds + 2)}>Ask again</button>
		@try {
			<ol data-asked>
				@for (const entry of asked; key entry.id) {
					<li>{label(entry.id)}</li>
				}
			</ol>
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
	'pages/plain.tsrx': `import { state } from '@markless/core';

export default function Plain() @{
	let names = state<string[]>(['a']);

	<main data-page="plain">
		<a data-to-entries href="/entries">entries</a>
		<button onClick={() => (names = [...names, 'n' + names.length])}>Name</button>
		<ul>
			@for (const name of names; key name) {
				<li>{name}</li>
			}
		</ul>
	</main>
}
`,
	'pages/middle.tsrx': `export default function Middle() @{
	<main data-page="middle">
		<a data-to-entries href="/entries">entries</a>
	</main>
}
`,
	'pages/entries.tsrx': `import { computed, state } from '@markless/core';
import { loadEntries } from '../src/entries.ts';

type Task = { readonly id: number; readonly done: boolean; readonly title: string };

export default function Entries() @{
	let tasks = state<Task[]>([{ id: 1, done: false, title: 'first' }]);
	let rounds = state(1);
	let polls = state(1);
	const asked = computed(async () => await loadEntries(rounds));
	const polled = computed(async () => await loadEntries(polls));

	<main data-page="entries">
		<a data-to-start href="/">start</a>
		<button onClick={() => (tasks = [...tasks, { id: tasks.length + 1, done: tasks.length % 2 === 1, title: 'task ' + (tasks.length + 1) }])}>Add task</button>
		<button onClick={() => (rounds = rounds + 2)}>Ask again</button>
		<button
			attach={(button) => {
				let timer: ReturnType<typeof setInterval> | undefined;
				const start = () => {
					timer = setInterval(() => {
						polls = polls + 1;
						if (polls >= 3) clearInterval(timer);
					}, 50);
				};
				button.addEventListener('click', start);
				return () => (clearInterval(timer), button.removeEventListener('click', start));
			}}
		>
			Start polling
		</button>
		<ul data-tasks>
			@for (const task of tasks; key task.id) {
				<li>
					<span>{task.title}</span>
					@if (task.done) {
						<em>done</em>
					} @else {
						<b>open</b>
					}
				</li>
			}
		</ul>
		@try {
			<ol data-asked>
				@for (const entry of asked; key entry.id) {
					<li>
						@switch (entry.kind) {
							@case 'alert': {
								<strong>{entry.text}</strong>
							}
							@default: {
								<span>{entry.text}</span>
							}
						}
					</li>
				}
			</ol>
		} @pending {
			<p>loading</p>
		}
		@try {
			<ol data-polled>
				@for (const entry of polled; key entry.id) {
					<li>
						@if (entry.kind === 'alert') {
							<strong>{entry.text}</strong>
						} @else {
							<span>{entry.text}</span>
						}
					</li>
				}
			</ol>
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-branch-rows-nav-'));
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
}, 240_000);

afterAll(async () => {
	await server?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

const arrivals: Record<string, (page: Page) => Promise<void>> = {
	'a direct load': async (page) => {
		await page.goto('/entries');
	},
	'a link from a page whose list has an @empty arm': async (page) => {
		await page.goto('/');
		await page.locator('[data-to-entries]').click();
	},
	'Back then Forward': async (page) => {
		await page.goto('/');
		await page.locator('[data-to-entries]').click();
		await page.locator('[data-page="entries"]').waitFor();
		await page.goBack();
		await page.locator('[data-page="start"]').waitFor();
		await page.goForward();
	},
	'two links in a row': async (page) => {
		await page.goto('/');
		await page.locator('[data-to-middle]').click();
		await page.locator('[data-page="middle"]').waitFor();
		await page.locator('[data-to-entries]').click();
	},
	'a link after a list of plain rows built a row': async (page) => {
		await page.goto('/plain');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Name' }).click();
		await expect.poll(() => page.locator('ul li').allTextContents()).toEqual(['a', 'n1']);
		await page.locator('[data-to-entries]').click();
	},
	'the same link a second time': async (page) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Name' }).click();
		await page.locator('[data-to-entries]').click();
		await page.locator('[data-page="entries"]').waitFor();
		await page.locator('[data-to-start]').click();
		await page.locator('[data-page="start"]').waitFor();
		await page.locator('[data-to-entries]').click();
	},
	'a link after the @empty list built a row': async (page) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Name' }).click();
		await expect.poll(() => page.locator('ul li').allTextContents()).toEqual(['x0']);
		await page.locator('[data-to-entries]').click();
	},
};

async function arrive(arrival: (page: Page) => Promise<void>, run: (page: Page) => Promise<void>) {
	const context = await browser.newContext({ baseURL: server.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await arrival(page);
		await page.locator('[data-page="entries"]').waitFor();
		await page.waitForLoadState('networkidle');
		await run(page);
		expect(errors).toEqual([]);
		await expect.poll(() => page.locator('[aria-busy="true"]').count()).toBe(0);
	} finally {
		await context.close();
	}
}

for (const [name, arrival] of Object.entries(arrivals))
	describe(`after ${name}`, () => {
		test('a state write adds rows whose @if picks an arm per row', async () => {
			await arrive(arrival, async (page) => {
				await page.getByRole('button', { name: 'Add task' }).click();
				await page.getByRole('button', { name: 'Add task' }).click();
				await expect
					.poll(() => page.locator('[data-tasks] li').allTextContents())
					.toEqual(['firstopen', 'task 2done', 'task 3open']);
			});
		});

		test('an async value asked again adds rows whose @switch picks a case per row', async () => {
			await arrive(arrival, async (page) => {
				await expect.poll(() => page.locator('[data-asked] li').count()).toBe(1);
				await page.getByRole('button', { name: 'Ask again' }).click();
				await expect
					.poll(() => page.locator('[data-asked] li > *').evaluateAll(texts))
					.toEqual(['SPAN entry 1', 'STRONG entry 2', 'SPAN entry 3']);
			});
		});

		test('a poll adds rows whose @if picks an arm per row', async () => {
			await arrive(arrival, async (page) => {
				await expect.poll(() => page.locator('[data-polled] li').count()).toBe(1);
				await page.getByRole('button', { name: 'Start polling' }).click();
				await expect
					.poll(() => page.locator('[data-polled] li > *').evaluateAll(texts))
					.toEqual(['SPAN entry 1', 'STRONG entry 2', 'SPAN entry 3']);
			});
		});
	});

test('a list whose new row throws while it is built does not stay busy', async () => {
	const context = await browser.newContext({ baseURL: server.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto('/throws');
		await page.waitForLoadState('networkidle');
		await page.getByRole('button', { name: 'Ask again' }).click();
		await expect.poll(() => errors).toEqual(['no label for 3']);
		await expect.poll(() => page.locator('[aria-busy="true"]').count()).toBe(0);
	} finally {
		await context.close();
	}
});

function texts(elements: Element[]): string[] {
	return elements.map((element) => `${element.tagName} ${element.textContent}`);
}
