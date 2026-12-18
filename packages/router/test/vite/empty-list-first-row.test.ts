import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A row component reading a widget rooted above its list (a page-level shared(), a family root), or beside a component reading a subtree shared() the page never renders, builds the rows the list gains after resume.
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

type Shape = {
	readonly imports: string;
	readonly row: string;
	readonly head?: string;
	readonly open: string;
	readonly close: string;
};

const jobProps = '{ job }: { readonly job: { readonly id: string; readonly title: string } }';

const shapes: Record<string, Shape> = {
	plain: {
		imports: '',
		row: `function Row(${jobProps}) @{
	<li data-testid="row"><span data-testid="title">{job.title}</span></li>
}`,
		open: '<ul>',
		close: '</ul>',
	},
	page: {
		imports: `import { shared } from '@markless/core';`,
		row: `const board = shared(() => {
	const label = state('jobs');
	return { label };
}, { scope: 'subtree' });

function Row(${jobProps}) @{
	const b = board();

	<li data-testid="row" data-board={b.label}><span data-testid="title">{job.title}</span></li>
}`,
		head: '	const b = board();',
		open: '<section data-label={b.label}><ul>',
		close: '</ul></section>',
	},
	sibling: {
		imports: `import { shared } from '@markless/core';`,
		row: `const board = shared(() => {
	const label = state('jobs');
	return { label };
}, { scope: 'subtree' });

export function Board() @{
	const b = board();

	<p>{b.label}</p>
}

function Row(${jobProps}) @{
	<li data-testid="row"><span data-testid="title">{job.title}</span></li>
}`,
		open: '<ul>',
		close: '</ul>',
	},
	table: {
		imports: `import { table } from '@markless/ui';`,
		row: `function Row(${jobProps}) @{
	<table.item value={job.id} data-testid="row"><td data-testid="title">{job.title}</td></table.item>
}`,
		open: '<table.root><tbody>',
		close: '</tbody></table.root>',
	},
	gridlist: {
		imports: `import { gridlist } from '@markless/ui';`,
		row: `function Row(${jobProps}) @{
	<gridlist.item value={job.id} data-testid="row"><span data-testid="title">{job.title}</span></gridlist.item>
}`,
		open: '<gridlist.root><div role="none">',
		close: '</div></gridlist.root>',
	},
};

const pressPage = (
	name: string,
	shape: Shape,
	seeded: boolean,
) => `import { state } from '@markless/core';
${shape.imports}

${shape.row}

export default function ${name}() @{
	let jobs = state<ReadonlyArray<{ readonly id: string; readonly title: string }>>(${seeded ? `[{ id: 'seed', title: 'Seed' }]` : '[]'});
${shape.head ?? ''}

	<main>
		<button type="button" data-testid="add" onClick={() => (jobs = [...jobs, { id: 'j' + jobs.length, title: 'Job ' + jobs.length }])}>Add</button>
		${shape.open}
			@for (const job of jobs; key job.id) {
				<Row job={job} />
			}
		${shape.close}
	</main>
}
`;

const refetchPage = (
	name: string,
	shape: Shape,
) => `import { computed, state } from '@markless/core';
${shape.imports}
import { loadJobs } from '../src/jobs.ts';

${shape.row}

export default function ${name}() @{
	let polls = state(0);
	const jobs = computed(async () => {
		polls;
		return await loadJobs();
	});
${shape.head ?? ''}

	<main>
		<button type="button" data-testid="refetch" onClick={() => polls++}>Refetch</button>
		@try {
			${shape.open}
				@for (const job of jobs; key job.id) {
					<Row job={job} />
				}
			${shape.close}
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;

const jobsModule = `export async function loadJobs(): Promise<ReadonlyArray<{ readonly id: string; readonly title: string }>> {
	const added = typeof window !== 'undefined' && (globalThis as { __jobAdded?: true }).__jobAdded;
	return added ? [{ id: 'remote', title: 'Remote job' }] : [];
}
`;

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-empty-list-first-row-')));
	const files: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';

export default { plugins: [ui(), markless(), router()] };
`,
		'document.tsrx': document,
		'src/jobs.ts': jobsModule,
	};
	for (const [name, shape] of Object.entries(shapes)) {
		const title = name[0]!.toUpperCase() + name.slice(1);
		files[`pages/press-${name}.tsrx`] = pressPage(`Press${title}Page`, shape, false);
		files[`pages/seeded-${name}.tsrx`] = pressPage(`Seeded${title}Page`, shape, true);
		files[`pages/refetch-${name}.tsrx`] = refetchPage(`Refetch${title}Page`, shape);
	}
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
let devRoot: string;
let built: BuiltServer;
let dev: FixtureDevServer;
const browsers: Partial<Record<'chromium' | 'webkit', Browser>> = {};

beforeAll(async () => {
	[buildRoot, devRoot] = await Promise.all([writeApp(), writeApp()]);
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root: buildRoot, configFile: join(buildRoot, 'vite.config.ts') });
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
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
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

describe.each(['chromium', 'webkit'] as const)('%s', (browserName) => {
	describe.each(['build', 'dev'] as const)('%s', (mode) => {
		test.each(Object.keys(shapes))(
			'%s: a list that starts empty builds its first row on a press, then the next',
			async (name) => {
				await visit(browserName, mode, `/press-${name}`, async (page) => {
					expect(await page.getByTestId('row').count()).toBe(0);
					await page.getByTestId('add').click();
					await expect.poll(() => titles(page)).toEqual(['Job 0']);
					await page.getByTestId('add').click();
					await expect.poll(() => titles(page)).toEqual(['Job 0', 'Job 1']);
				});
			},
		);

		test.each(Object.keys(shapes))(
			'%s: a list that starts empty builds its first row when a refetch brings one',
			async (name) => {
				await visit(browserName, mode, `/refetch-${name}`, async (page) => {
					expect(await page.getByTestId('row').count()).toBe(0);
					await page.evaluate(() => {
						(globalThis as { __jobAdded?: true }).__jobAdded = true;
					});
					await page.getByTestId('refetch').click();
					await expect.poll(() => titles(page)).toEqual(['Remote job']);
				});
			},
		);

		test.each(Object.keys(shapes))(
			'%s: a list that starts with a row builds the next one after it',
			async (name) => {
				await visit(browserName, mode, `/seeded-${name}`, async (page) => {
					expect(await titles(page)).toEqual(['Seed']);
					await page.getByTestId('add').click();
					await expect.poll(() => titles(page)).toEqual(['Seed', 'Job 1']);
				});
			},
		);
	});
});
