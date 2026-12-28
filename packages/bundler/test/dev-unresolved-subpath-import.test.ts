import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

const root = resolve(import.meta.dirname, '../../..');
const cleanupRoots: string[] = [];
afterEach(async () => {
	await Promise.all(
		cleanupRoots.splice(0).map((path) => rm(path, { force: true, recursive: true })),
	);
});

const pageImporting = (specifier: string) =>
	`import { Counter } from '${specifier}';\n\n` +
	'export default function Page() @{\n\t<main>\n\t\t<Counter />\n\t</main>\n}\n';

async function createFixture() {
	const fixtureRoot = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-subpath-')));
	cleanupRoots.push(fixtureRoot);
	await mkdir(join(fixtureRoot, 'components'), { recursive: true });
	await mkdir(join(fixtureRoot, 'pages'), { recursive: true });
	await writeFile(join(fixtureRoot, 'index.html'), '<html><head></head><body></body></html>');
	await writeFile(
		join(fixtureRoot, 'package.json'),
		JSON.stringify({
			name: 'subpath-fixture',
			type: 'module',
			imports: { '#ui/*': './components/*' },
		}),
	);
	await writeFile(
		join(fixtureRoot, 'components', 'counter.tsui'),
		"import { state } from '@markless/core';\n\n" +
			'export function Counter() @{\n' +
			'\tlet count = state(0);\n' +
			'\t<button onClick={() => count++}>{count}</button>\n}\n',
	);
	const page = join(fixtureRoot, 'pages', 'home.tsui');
	await writeFile(page, pageImporting('#ui/gone.tsui'));
	return { page, root: fixtureRoot };
}

const failureOf = (promise: Promise<unknown>) =>
	promise.then(
		() => undefined,
		(error: unknown) => (error instanceof Error ? error.message : String(error)),
	);

test('a page whose package subpath import no longer resolves names that import, and renders again once it is fixed', async () => {
	const fixture = await createFixture();
	let server: ViteDevServer | undefined;
	try {
		server = await createServer({
			configFile: false,
			root: fixture.root,
			logLevel: 'silent',
			environments: {
				ssr: {
					consumer: 'server',
					build: { rolldownOptions: { input: { prerender: fixture.page } } },
				},
			},
			plugins: [markless({ executionLog: 'never' })],
			resolve: { alias: marklessSourceAliases(root) },
			server: { middlewareMode: true, ws: false, watch: null },
		});
		const environments = [server.environments.ssr, server.environments.client];
		const broken = await Promise.all(
			environments.map((environment) =>
				failureOf(environment.transformRequest('/pages/home.tsui')),
			),
		);
		for (const message of broken) {
			expect(message).toContain('#ui/gone.tsui');
			expect(message).not.toContain('must be a non-empty string');
		}

		await writeFile(fixture.page, pageImporting('#ui/counter.tsui'));
		for (const environment of environments) {
			const changed = environment.moduleGraph.getModulesByFile(fixture.page) ?? [];
			for (const module of changed) environment.moduleGraph.invalidateModule(module);
		}
		const fixed = await Promise.all(
			environments.map((environment) =>
				failureOf(environment.transformRequest('/pages/home.tsui')),
			),
		);
		expect(fixed).toEqual([undefined, undefined]);
	} finally {
		await server?.close();
	}
});
