import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Browser, Page } from '@playwright/test';
import { buildFixture } from '../../router/test/support/fixture-build.ts';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { listenOnFreePort } from './helpers/listen.ts';

// A shared() widget declared in its page's own file: a part's text that only a derived value answers reads the
// root's seed, as the same text beside another read of the shared value does.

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

const page = (itemText: string) => `import { shared, state } from '@markless/core';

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

async function itemTexts(source: string): Promise<string[]> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-same-file-seed-')));
	roots.push(root);
	await mkdir(join(root, 'src'), { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['bundler', 'core'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await writeFile(join(root, 'package.json'), '{"name":"same-file-seed","type":"module"}');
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
		"import { render } from '@markless/core';\nimport { App } from './page.tsrx';\n\nawait render(App, { target: document.querySelector('#app')! });\n",
	);
	await writeFile(join(root, 'src/page.tsrx'), source);
	const outDir = join(root, 'dist');
	await buildFixture({ root, configFile: join(root, 'vite.config.ts'), build: { outDir } });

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
	const tab: Page = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	try {
		await tab.goto(`http://127.0.0.1:${port}/`);
		await expect.poll(() => tab.locator('[data-page="picks"]').count()).toBe(1);
		expect(errors).toEqual([]);
		return await tab.locator('[data-item]').allTextContents();
	} finally {
		await tab.close();
		server.close();
	}
}

test('a part text beside another read of the shared value reads the root seed', async () => {
	expect(
		await itemTexts(
			page("{picks.chosen.includes(value) ? 'on' : 'off'}|{picks.chosen.length}"),
		),
	).toEqual(['on|1', 'off|1']);
}, 120_000);

// Expected to fail until the browser's first paint derives a same-file part's computed against its root's seed.
test.fails('a part text only a derived value answers reads the root seed', async () => {
	expect(await itemTexts(page("{picks.chosen.includes(value) ? 'on' : 'off'}"))).toEqual([
		'on',
		'off',
	]);
}, 120_000);
