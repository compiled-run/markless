import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Values an app port found silently wrong, each reduced to a neutral page on a production build.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let server: BuiltServer;
let browser: Browser;

const files: Record<string, string> = {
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
	'lib/served.ts': `let served = 0;

export function nextServed(): number {
	return ++served;
}
`,
	'lib/task-list.ts': `let done: number[] = [];

export type Task = { readonly id: number; readonly text: string; readonly done: boolean };

// The caller passes the version it read, so a write to it loads the list again.
export async function loadTasks(_version: number): Promise<Task[]> {
	await new Promise((resolve) => setTimeout(resolve, 5));
	return [1, 2].map((id) => ({ id, text: \`task \${id}\`, done: done.includes(id) }));
}

export async function toggleTask(id: number): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 5));
	done = done.includes(id) ? done.filter((each) => each !== id) : [...done, id];
}
`,
	'pages/child-rows-state.tsrx': `import { state } from '@markless/core';

type Task = { readonly id: number; readonly text: string; readonly done: boolean };

function TaskRow({ task, onToggle }: { readonly task: Task; readonly onToggle: (id: number) => void }) @{
	<li data-task={task.id} role="checkbox" aria-checked={task.done ? 'true' : 'false'} onClick={() => onToggle(task.id)}>{task.text}</li>
}

function TaskList({ tasks, onToggle }: { readonly tasks: readonly Task[]; readonly onToggle: (id: number) => void }) @{
	<ul>
		@for (const task of tasks; key task.id) {
			<TaskRow task={task} onToggle={onToggle} />
		}
	</ul>
}

export default function ChildRowsState() @{
	let tasks = state([
		{ id: 1, text: 'task 1', done: false },
		{ id: 2, text: 'task 2', done: false },
	]);

	<main>
		<TaskList tasks={tasks} onToggle={(id: number) => (tasks = tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)))} />
	</main>
}
`,
	'pages/rebuilt-row-if.tsrx': `import { state } from '@markless/core';
import { Crowd } from '../lib/crowd.tsrx';

type Person = { readonly id: string; readonly name: string };

function Line({ open, label, onPick }: { readonly open: boolean; readonly label: string; readonly onPick: () => void }) @{
	<span title={open ? 'open' : 'shut'}>
		@if (open) {
			<b onClick={onPick}>open {label}</b>
		} @else {
			<i onClick={onPick}>shut {label}</i>
		}
	</span>
}

function People({ open, people, onPick }: { readonly open: boolean; readonly people: readonly Person[]; readonly onPick: () => void }) @{
	<ul>
		@for (const person of people; key person.id) {
			<li><Line open={open} label={person.name} onPick={onPick} /></li>
		}
	</ul>
}

function Shell({ shown, folk, onPick }: { readonly shown: boolean; readonly folk: readonly Person[]; readonly onPick: () => void }) @{
	<section data-list="handed on"><People open={shown} people={folk} onPick={onPick} /></section>
}

export default function RebuiltRowIf() @{
	let open = state(false);
	let picked = state('');
	let people = state([
		{ id: 'a', name: 'Ann' },
		{ id: 'b', name: 'Bob' },
	]);

	<main>
		<button type="button" onClick={() => (people = people.filter((person) => person.id !== 'b'))}>Drop</button>
		<button type="button" onClick={() => (people = [...people, { id: 'b', name: 'Bea' }])}>Add</button>
		<button type="button" onClick={() => (open = !open)}>Flip</button>
		<button type="button" onClick={() => (people = people.map((person) => ({ ...person, name: person.name + '!' })))}>Rename</button>
		<output>{picked}</output>
		<section data-list="same"><People open={open} people={people} onPick={() => (picked = 'same')} /></section>
		<section data-list="opposite"><People open={!open} people={people} onPick={() => (picked = 'opposite')} /></section>
		<Shell shown={open} folk={people} onPick={() => (picked = 'handed on')} />
		<section data-list="imported"><Crowd open={!open} people={people} onPick={() => (picked = 'imported')} /></section>
	</main>
}
`,
	'lib/crowd.tsrx': `type Person = { readonly id: string; readonly name: string };

function Entry({ open, label, onPick }: { readonly open: boolean; readonly label: string; readonly onPick: () => void }) @{
	<span title={open ? 'open' : 'shut'}>
		@if (open) {
			<b onClick={onPick}>open {label}</b>
		} @else {
			<i onClick={onPick}>shut {label}</i>
		}
	</span>
}

export function Crowd({ open, people, onPick }: { readonly open: boolean; readonly people: readonly Person[]; readonly onPick: () => void }) @{
	<ul>
		@for (const person of people; key person.id) {
			<li><Entry open={open} label={person.name} onPick={onPick} /></li>
		}
	</ul>
}
`,
	'pages/child-rows-reload.tsrx': `import { computed, state } from '@markless/core';
import { loadTasks, toggleTask, type Task } from '../lib/task-list.ts';

function TaskRow({ task, onToggle }: { readonly task: Task; readonly onToggle: (id: number) => void }) @{
	const checked = computed(() => (task.done ? 'true' : 'false'));

	<li data-task={task.id} role="checkbox" aria-checked={checked} onClick={() => onToggle(task.id)}>{task.text}</li>
}

function TaskList({ tasks, onToggle }: { readonly tasks: readonly Task[]; readonly onToggle: (id: number) => void }) @{
	<ul>
		@for (const task of tasks; key task.id) {
			<TaskRow task={task} onToggle={onToggle} />
		}
	</ul>
}

export default function ChildRowsReload() @{
	let version = state(0);
	const tasks = computed(async () => loadTasks(version));
	const toggle = async (id: number) => {
		await toggleTask(id);
		version = version + 1;
	};

	<main>
		@try {
			<TaskList tasks={tasks} onToggle={toggle} />
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
	'pages/visible-page.tsrx':`import { computed } from '@markless/core';

export default function VisiblePage() @{
	const rows = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 5));
		return ['a', 'b', 'c'];
	});
	const count = computed(() => rows.length);

	<main>
		@try {
			<p data-count>{count}</p>
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
	'pages/visible-literal.tsrx': `import { computed } from '@markless/core';

function Tasks({ perPage, empty }: { readonly perPage: number; readonly empty: string }) @{
	const data = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 5));
		return ['a', 'b', 'c', 'd'];
	});
	const visible = computed(() => data.slice(0, perPage));

	@try {
		<section>
			<p hidden={visible.length > 0}>{empty}</p>
			<ul>
				@for (const task of visible; key task) {
					<li>{task}</li>
				}
			</ul>
		</section>
	} @pending {
		<p>loading</p>
	}
}

export default function VisibleLiteral() @{
	<main>
		<Tasks perPage={2} empty="none" />
	</main>
}
`,
	'pages/visible-state.tsrx': `import { computed, state } from '@markless/core';

function Tasks({ perPage }: { readonly perPage: number }) @{
	const data = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 5));
		return ['a', 'b', 'c', 'd'];
	});
	const visible = computed(() => data.slice(0, perPage));

	@try {
		<ul>
			@for (const task of visible; key task) {
				<li>{task}</li>
			}
		</ul>
	} @pending {
		<p>loading</p>
	}
}

export default function VisibleState() @{
	let size = state(2);

	<main>
		<button type="button" onClick={() => (size = 3)}>Three</button>
		<Tasks perPage={size} />
	</main>
}
`,
	'pages/same-address.tsrx': `import { navigate } from '@markless/router';
import { nextServed } from '../lib/served.ts';

export default function SameAddress() @{
	const at = nextServed();

	<main>
		<p data-served>{at}</p>
		<button type="button" onClick={() => navigate(location.href)}>Again</button>
	</main>
}
`,
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-port-defects-'));
	const all: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		...files,
	};
	for (const [path, source] of Object.entries(all)) {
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

test('a sync computed over an async computed, read inside @try, renders', async () => {
	await visit('/visible-page', async (page) => {
		await expect.poll(() => page.locator('[data-count]').textContent()).toBe('3');
	});
});

test("a child's sync computed over its async computed and a prop passed a literal renders inside @try", async () => {
	await visit('/visible-literal', async (page) => {
		await expect.poll(() => page.locator('li').allTextContents()).toEqual(['a', 'b']);
		expect(await page.locator('main p').isHidden()).toBe(true);
	});
});

test("a child's sync computed over its async computed and a prop passed parent state follows the state", async () => {
	await visit('/visible-state', async (page) => {
		await expect.poll(() => page.locator('li').allTextContents()).toEqual(['a', 'b']);
		await page.getByRole('button', { name: 'Three' }).click();
		await expect.poll(() => page.locator('li').allTextContents()).toEqual(['a', 'b', 'c']);
	});
});

test("a child's keyed component row shows the item its parent replaced under the same key", async () => {
	await visit('/child-rows-state', async (page) => {
		await page.locator('[data-task="1"]').click();
		await expect.poll(() => page.locator('[data-task="1"]').getAttribute('aria-checked')).toBe('true');
		await page.locator('[data-task="1"]').click();
		await expect.poll(() => page.locator('[data-task="1"]').getAttribute('aria-checked')).toBe('false');
		expect(await page.locator('[data-task="2"]').getAttribute('aria-checked')).toBe('false');
	});
});

test("a row built again follows the props its own component's list was given", async () => {
	await visit('/rebuilt-row-if', async (page) => {
		const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
		// Opposite lists prove each row follows its own list's prop.
		const showsRows = async (open: boolean, names: readonly string[]) => {
			for (const [list, shown] of [['same', open], ['opposite', !open], ['handed on', open], ['imported', !open]] as const) {
				const state = shown ? 'open' : 'shut';
				const lines = page.locator(`[data-list="${list}"] li span`);
				await expect
					.poll(() => lines.evaluateAll((all) => all.map((line) => `${line.getAttribute('title')}: ${line.textContent}`)), { message: list })
					.toEqual(names.map((name) => `${state}: ${state} ${name}`));
			}
		};
		await showsRows(false, ['Ann', 'Bob']);
		await press('Drop');
		await press('Add');
		await showsRows(false, ['Ann', 'Bea']);
		await press('Flip');
		await showsRows(true, ['Ann', 'Bea']);
		for (const list of ['same', 'opposite', 'handed on', 'imported']) {
			await page.locator(`[data-list="${list}"] li`).last().locator('b, i').click();
			await expect.poll(() => page.locator('output').textContent()).toBe(list);
		}
		await press('Rename');
		await showsRows(true, ['Ann!', 'Bea!']);
		await press('Flip');
		await showsRows(false, ['Ann!', 'Bea!']);
	});
});

test("a row component's computed over its prop follows the parent's async list when it loads again", async () => {
	await visit('/child-rows-reload', async (page) => {
		await page.locator('[data-task="2"]').click();
		await expect.poll(() => page.locator('[data-task="2"]').getAttribute('aria-checked')).toBe('true');
		expect(await page.locator('[data-task="1"]').getAttribute('aria-checked')).toBe('false');
	});
});

// Whether an author can ask the server for the page already shown, short of a document reload, is not specified yet.
test('navigate() to the address already shown keeps the page without asking the server', async () => {
	await visit('/same-address', async (page) => {
		const first = await page.locator('[data-served]').textContent();
		let asked = 0;
		page.on('request', (request) => {
			if (new URL(request.url()).pathname === '/same-address') asked++;
		});
		await page.getByRole('button', { name: 'Again' }).click();
		await page.waitForLoadState('networkidle');
		expect(asked).toBe(0);
		expect(await page.locator('[data-served]').textContent()).toBe(first);
	});
});
