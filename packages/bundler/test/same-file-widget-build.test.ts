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

beforeAll(async () => {
	browser = await launchBrowser();
}, 60_000);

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

async function buildApp(page: string, entry: string): Promise<string> {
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
	await writeFile(
		join(root, 'index.html'),
		'<div id="app"></div>\n<script type="module" src="/src/main.ts"></script>\n',
	);
	await writeFile(
		join(root, 'src/main.ts'),
		`import { render } from '@markless/core';\nimport { ${entry} } from './page.tsrx';\n\nawait render(${entry}, { target: document.querySelector('#app')! });\n`,
	);
	await writeFile(join(root, 'src/page.tsrx'), page);
	const outDir = join(root, 'dist');
	await buildFixture({ root, configFile: join(root, 'vite.config.ts'), build: { outDir } });
	return outDir;
}

async function openBuilt(
	outDir: string,
	run: (page: import('@playwright/test').Page) => Promise<void>,
) {
	const server = createServer(async (request, response) => {
		const path = request.url === '/' ? '/index.html' : request.url!.split('?')[0]!;
		try {
			const body = await readFile(resolve(outDir, `.${path}`));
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
		await page.goto(`http://127.0.0.1:${port}/`);
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await page.close();
		server.close();
	}
}

test('a page with a shared() widget declared and exported above it in its own file builds and renders the page', async () => {
	const outDir = await buildApp(picksPage, 'App');

	await openBuilt(outDir, async (page) => {
		await expect.poll(() => page.locator('[data-page="picks"]').count()).toBe(1);
		expect(await page.locator('[data-item]').allTextContents()).toEqual(['one', 'two']);
		expect(await page.locator('[data-count]').textContent()).toBe('1');
	});
}, 120_000);

test('a page with an exported part above it in its own file, shown in an @if arm, builds and renders the page', async () => {
	const outDir = await buildApp(ledgerPage, 'Ledger');

	await openBuilt(outDir, async (page) => {
		await expect.poll(() => page.locator('[data-page="ledger"]').count()).toBe(1);
		expect(await page.locator('[data-tally]').count()).toBe(0);
		await page.locator('button').click();
		await expect.poll(() => page.locator('output').textContent()).toBe('1');
		expect(await page.locator('[data-tally]').textContent()).toBe('started');
	});
}, 120_000);

test('a page declared after an unrelated exported component in its own file builds and renders the page', async () => {
	const outDir = await buildApp(unrelatedPage, 'Counter');

	await openBuilt(outDir, async (page) => {
		await expect.poll(() => page.locator('[data-page="counter"]').count()).toBe(1);
		expect(await page.locator('[data-banner]').count()).toBe(0);
		await page.locator('button').click();
		await expect.poll(() => page.locator('output').textContent()).toBe('1');
	});
}, 120_000);
