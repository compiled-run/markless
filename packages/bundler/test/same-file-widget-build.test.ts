import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Browser } from '@playwright/test';
import { buildFixture } from '../../router/test/support/fixture-build.ts';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { listenOnFreePort } from './helpers/listen.ts';

// A client-only page that declares the components it renders, exported, above itself in its own file still builds and renders as the page.

const packagesRoot = resolve(import.meta.dirname, '../..');
const roots: string[] = [];
let browser: Browser | undefined;
const builtTo = new Map<keyof typeof pages, string>();

beforeAll(async () => {
	await buildPages('picks', 'ledger', 'counter');
	// Built apart: a page with a component in an @if arm turns on a seed read these two must do without.
	await buildPages('seeded-beside', 'seeded-derived');
	browser = await launchBrowser();
}, 120_000);

afterAll(async () => {
	await browser?.close();
	await Promise.all(roots.map((path) => rm(path, { force: true, recursive: true })));
});

const picksPage = `import { shared, state } from '@markless/core';

export const picksState = shared(
	() => {
		const picks = state({ chosen: [] as string[] });

		return { ...picks };
	},
	{ scope: 'subtree' },
);

export function PicksRoot({ chosen, children }: { readonly chosen: string[]; readonly children?: unknown }) @{
	const picks = picksState();
	picks.chosen = chosen;

	<div data-picks>{children}</div>
}

export function PicksItem({ value }: { readonly value: string }) @{
	const picks = picksState();

	<span data-item={value}>{value}</span>
}

export function PicksCount() @{
	const picks = picksState();

	<b data-count>{picks.chosen.length}</b>
}

export function App() @{
	<main data-page="picks">
		<PicksRoot chosen={['one']}>
			<PicksItem value="one" />
			<PicksItem value="two" />
			<PicksCount />
		</PicksRoot>
	</main>
}
`;

const ledgerPage = `import { state } from '@markless/core';

export function Tally({ label }: { readonly label: string }) @{
	<em data-tally>{label}</em>
}

export function Ledger() @{
	let entries = state(0);

	<section data-page="ledger">
		<button type="button" onClick={() => entries++}>add</button>
		<output>{entries}</output>
		@if (entries > 0) {
			<Tally label="started" />
		}
	</section>
}
`;

const unrelatedPage = `import { state } from '@markless/core';

export function Banner({ text }: { readonly text: string }) @{
	<header data-banner>{text}</header>
}

export function Counter() @{
	let clicks = state(0);

	<section data-page="counter">
		<button type="button" onClick={() => clicks++}>add</button>
		<output>{clicks}</output>
	</section>
}
`;

// A shared() widget in its page's own file, whose item text reads the state its root seeded.
const seededPage = (itemText: string) => `import { shared, state } from '@markless/core';

const picksState = shared(
	() => {
		const picks = state({ chosen: [] as string[] });

		return { ...picks };
	},
	{ scope: 'subtree' },
);

function PicksRoot({ chosen, children }: { readonly chosen: string[]; readonly children?: unknown }) @{
	const picks = picksState();
	picks.chosen = chosen;

	<div>{children}</div>
}

function PicksItem({ value }: { readonly value: string }) @{
	const picks = picksState();

	<span data-item={value}>${itemText}</span>
}

export function App() @{
	<main data-page="picks">
		<PicksRoot chosen={['one']}>
			<PicksItem value="one" />
			<PicksItem value="two" />
		</PicksRoot>
	</main>
}
`;

// Each page's source and the component its own entry renders; one build holds them all.
const pages = {
	picks: { source: picksPage, entry: 'App' },
	ledger: { source: ledgerPage, entry: 'Ledger' },
	counter: { source: unrelatedPage, entry: 'Counter' },
	'seeded-beside': {
		source: seededPage("{picks.chosen.includes(value) ? 'on' : 'off'}|{picks.chosen.length}"),
		entry: 'App',
	},
	'seeded-derived': { source: seededPage("{picks.chosen.includes(value) ? 'on' : 'off'}"), entry: 'App' },
} as const;

async function buildPages(...names: (keyof typeof pages)[]): Promise<void> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-same-file-widget-')));
	roots.push(root);
	await mkdir(join(root, 'src'), { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['bundler', 'core'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await writeFile(join(root, 'package.json'), '{"name":"same-file-widget","type":"module"}');
	await writeFile(
		join(root, 'vite.config.ts'),
		"import { markless } from '@markless/bundler/vite';\n\nexport default { plugins: [markless()] };\n",
	);
	const outDir = join(root, 'dist');
	for (const name of names) {
		const { source, entry } = pages[name];
		builtTo.set(name, outDir);
		await writeFile(
			join(root, `${name}.html`),
			`<div id="app"></div>\n<script type="module" src="/src/${name}.ts"></script>\n`,
		);
		await writeFile(
			join(root, `src/${name}.ts`),
			`import { render } from '@markless/core';\nimport { ${entry} } from './${name}-page.tsrx';\n\nawait render(${entry}, { target: document.querySelector('#app')! });\n`,
		);
		await writeFile(join(root, `src/${name}-page.tsrx`), source);
	}
	await buildFixture({
		root,
		configFile: join(root, 'vite.config.ts'),
		build: {
			outDir,
			rolldownOptions: { input: names.map((name) => join(root, `${name}.html`)) },
		},
	});
}

async function openBuilt(
	name: keyof typeof pages,
	run: (page: import('@playwright/test').Page) => Promise<void>,
) {
	const server = createServer(async (request, response) => {
		const path = request.url!.split('?')[0]!;
		try {
			const body = await readFile(resolve(builtTo.get(name)!, `.${path}`));
			response.setHeader(
				'content-type',
				path.endsWith('.js') ? 'text/javascript' : 'text/html',
			);
			response.end(body);
		} catch {
			response.statusCode = 404;
			response.end();
		}
	});
	const port = await listenOnFreePort(server);
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	try {
		await page.goto(`http://127.0.0.1:${port}/${name}.html`);
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await page.close();
		server.close();
	}
}

test('a page with a shared() widget declared and exported above it in its own file builds and renders the page', async () => {
	await openBuilt('picks', async (page) => {
		await expect.poll(() => page.locator('[data-page="picks"]').count()).toBe(1);
		expect(await page.locator('[data-item]').allTextContents()).toEqual(['one', 'two']);
		expect(await page.locator('[data-count]').textContent()).toBe('1');
	});
});

test('a page with an exported part above it in its own file, shown in an @if arm, builds and renders the page', async () => {
	await openBuilt('ledger', async (page) => {
		await expect.poll(() => page.locator('[data-page="ledger"]').count()).toBe(1);
		expect(await page.locator('[data-tally]').count()).toBe(0);
		await page.locator('button').click();
		await expect.poll(() => page.locator('output').textContent()).toBe('1');
		expect(await page.locator('[data-tally]').textContent()).toBe('started');
	});
});

test('a page declared after an unrelated exported component in its own file builds and renders the page', async () => {
	await openBuilt('counter', async (page) => {
		await expect.poll(() => page.locator('[data-page="counter"]').count()).toBe(1);
		expect(await page.locator('[data-banner]').count()).toBe(0);
		await page.locator('button').click();
		await expect.poll(() => page.locator('output').textContent()).toBe('1');
	});
});

async function itemTexts(name: keyof typeof pages): Promise<string[]> {
	let texts: string[] = [];
	await openBuilt(name, async (page) => {
		await expect.poll(() => page.locator('[data-page="picks"]').count()).toBe(1);
		texts = await page.locator('[data-item]').allTextContents();
	});
	return texts;
}

test('a part text beside another read of the shared value reads the root seed', async () => {
	expect(await itemTexts('seeded-beside')).toEqual(['on|1', 'off|1']);
});

// Expected to fail until the browser's first paint derives a same-file part's computed against its root's seed.
test.fails('a part text only a derived value answers reads the root seed', async () => {
	expect(await itemTexts('seeded-derived')).toEqual(['on', 'off']);
});
