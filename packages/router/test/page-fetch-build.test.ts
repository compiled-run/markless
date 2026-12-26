import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import { afterEach, expect, test } from 'vitest';
import { createBuilder } from 'vite';
import { pageFetchPlugin, pageFetchState } from '../src/vite/nitro-page-fetch.ts';

// The build decides whether pages render inside the router's fetch: only a page's own use of the global one counts.

let root = '';
afterEach(() => rm(root, { recursive: true, force: true }));

async function builtPageFetch(files: Record<string, string>): Promise<boolean> {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-page-fetch-')));
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	const state = pageFetchState();
	const builder = await createBuilder({
		root,
		configFile: false,
		logLevel: 'error',
		resolve: {
			alias: {
				'@markless/router/vite/runtime': join(import.meta.dirname, '../src/vite/runtime'),
			},
		},
		plugins: [pageFetchPlugin(state)],
		environments: {
			ssr: {
				build: {
					ssr: true,
					rolldownOptions: {
						input: join(root, 'server.ts'),
						moduleTypes: { '.tsui': 'ts' },
					},
				},
			},
		},
	});
	await builder.build(builder.environments.ssr!);
	return state.built !== undefined;
}

const server =
	"export { renderWithPageFetch } from 'virtual:markless-router/page-fetch';\nexport const load = [() => import('./pages/index.tsui'), () => import('./api/list.ts')];";
const plain = 'export default () => 1;';

test('a page that reaches the global fetch through another file gets it', async () => {
	expect(
		await builtPageFetch({
			'server.ts': server,
			'lib/ask.ts': "export const ask = () => fetch('/api/list');",
			'pages/index.tsui': "import { ask } from '../lib/ask.ts';\nexport default ask;",
			'api/list.ts': plain,
		}),
	).toBe(true);
});

test('an app whose endpoints alone fetch does not', async () => {
	expect(
		await builtPageFetch({
			'server.ts': server,
			'lib/ask.ts': "export const ask = () => fetch('https://elsewhere.test');",
			'pages/index.tsui': plain,
			'api/list.ts': "import { ask } from '../lib/ask.ts';\nexport default ask;",
		}),
	).toBe(false);
});

test('a fetch of the page’s own is left alone', async () => {
	expect(
		await builtPageFetch({
			'server.ts': server,
			'pages/index.tsui':
				'const fetch = (address: string) => address;\nexport default () => fetch("/api/list");',
			'api/list.ts': plain,
		}),
	).toBe(false);
});
