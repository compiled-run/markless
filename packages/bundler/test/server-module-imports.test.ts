import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test } from 'vitest';
import { serverModuleImports } from '../src/hooks/server-module-imports.ts';
import { createModuleSources } from '../src/module-sources.ts';
import { runtimeHost } from '../src/runtime-host.ts';

const roots: string[] = [];
afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

async function project(files: Record<string, string>): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-server-imports-')));
	roots.push(root);
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	return root;
}

function resolver(root: string) {
	return {
		resolve: async (specifier: string, importer?: string) =>
			specifier.startsWith('.')
				? { id: resolve(dirname(importer!), specifier) }
				: { id: join(root, 'node_modules', specifier, 'index.js') },
	};
}

test('an import reaches server code through app modules, never through a dynamic import or a package', async () => {
	const root = await project({
		'lib/env.ts': 'export const key = process.env.API_KEY;\n',
		'lib/through.ts': "export { key } from './env.ts';\n",
		'lib/split.ts':
			"export async function load() { if (import.meta.env.SSR) return (await import('./env.ts')).key; }\n",
		'lib/plain.ts': 'export const rows = 3;\n',
		'lib/node.ts':
			"import { readFileSync } from 'node:fs';\nexport const read = readFileSync;\n",
		'.env': 'API_KEY=1\n',
		'node_modules/pkg/index.js': 'export const key = process.env.API_KEY;\n',
	});
	const page = join(root, 'pages/index.tsui');
	const found = await serverModuleImports(
		resolver(root),
		page,
		[
			{ localName: 'key', source: '../lib/through.ts', kind: 'named' },
			{ localName: 'load', source: '../lib/split.ts', kind: 'named' },
			{ localName: 'rows', source: '../lib/plain.ts', kind: 'named' },
			{ localName: 'read', source: '../lib/node.ts', kind: 'named' },
			{ localName: 'text', source: '../.env', kind: 'default' },
			{ localName: 'packaged', source: 'pkg', kind: 'named' },
			{ localName: 'Shape', source: '../lib/env.ts', kind: 'named', typeOnly: true },
			{ localName: 'Child', source: './Child.tsui', kind: 'default' },
		],
		{
			root,
			envDir: root,
			packages: new Map(),
			targets: new Map(),
			sources: createModuleSources(runtimeHost),
		},
	);
	expect(found.toSorted()).toEqual(['../.env', '../lib/node.ts', '../lib/through.ts']);
});

test('a package that needs Node in the browser makes the module importing it server code; one with a browser build does not', async () => {
	const root = await project({
		'server/who.ts': "import { ask } from 'host';\nexport const who = () => ask();\n",
		'lib/bytes.ts': "import { bytes } from 'portable';\nexport const size = () => bytes();\n",
		'lib/later.ts': "import { later } from 'lazy';\nexport const wait = () => later();\n",
		'node_modules/host/index.js': "export { ask } from './inner.js';\n",
		'node_modules/host/inner.js':
			"import './index.js';\nimport { AsyncLocalStorage } from 'node:async_hooks';\nexport const ask = () => new AsyncLocalStorage();\n",
		'node_modules/portable/index.js':
			"import { Buffer } from 'buffer';\nexport const bytes = () => Buffer.from('a').length;\n",
		'node_modules/buffer/index.js': 'export const Buffer = { from: (text) => text };\n',
		'node_modules/lazy/index.js': "export const later = () => import('node:fs');\n",
	});
	const found = await serverModuleImports(
		resolver(root),
		join(root, 'pages/index.tsui'),
		[
			{ localName: 'who', source: '../server/who.ts', kind: 'named' },
			{ localName: 'size', source: '../lib/bytes.ts', kind: 'named' },
			{ localName: 'wait', source: '../lib/later.ts', kind: 'named' },
			{ localName: 'ask', source: 'host', kind: 'named' },
		],
		{
			root,
			envDir: root,
			packages: new Map(),
			targets: new Map(),
			sources: createModuleSources(runtimeHost),
		},
	);
	expect(found.toSorted()).toEqual(['../server/who.ts', 'host']);
});

test('a package is read once for a whole build, and again only when a workspace file of it changes', async () => {
	const root = await project({
		'app/lib/a.ts': "import { ask } from 'linked';\nexport const a = () => ask();\n",
		'app/lib/b.ts': "import { ask } from 'linked';\nexport const b = () => ask();\n",
		'packages/linked/index.js': "export { ask } from './inner.js';\n",
		'packages/linked/inner.js': 'export const ask = () => 1;\n',
	});
	const app = join(root, 'app');
	const packages = new Map();
	const targets = new Map();
	const sources = createModuleSources(runtimeHost);
	const ask = async (source: string) => {
		const resolved: string[] = [];
		const watched: string[] = [];
		const found = await serverModuleImports(
			{
				addWatchFile: (file: string) => void watched.push(file.slice(root.length + 1)),
				resolve: async (specifier: string, importer?: string) => {
					resolved.push(specifier);
					return {
						id: specifier.startsWith('.')
							? resolve(dirname(importer!), specifier)
							: join(root, 'packages', specifier, 'index.js'),
					};
				},
			},
			join(app, 'pages/index.tsui'),
			[{ localName: 'x', source, kind: 'named' }],
			{ root: app, envDir: app, packages, targets, sources },
		);
		return { found, resolved, watched };
	};
	expect(await ask('../lib/a.ts')).toEqual({
		found: [],
		resolved: ['../lib/a.ts', 'linked', './inner.js'],
		watched: ['app/lib/a.ts', 'packages/linked/index.js', 'packages/linked/inner.js'],
	});
	expect((await ask('../lib/b.ts')).resolved).toEqual(['../lib/b.ts', 'linked']);
	const edited = join(root, 'packages/linked/inner.js');
	await writeFile(
		edited,
		"import { AsyncLocalStorage } from 'node:async_hooks';\nexport const ask = () => new AsyncLocalStorage();\n",
	);
	sources.changed(edited);
	expect((await ask('../lib/b.ts')).found).toEqual(['../lib/b.ts']);
});

test('app modules many imports share are resolved once, and again when one is edited or an import was missing', async () => {
	const root = await project({
		'lib/a.ts': "import './shared.ts';\n",
		'lib/b.ts': "import './shared.ts';\nimport './a.ts';\n",
		'lib/shared.ts': "import './a.ts';\nimport './env.ts';\n",
	});
	const targets = new Map();
	const sources = createModuleSources(runtimeHost);
	const save = async (file: string, text: string) => {
		await writeFile(join(root, file), text);
		sources.changed(join(root, file));
	};
	const written = new Set<string>();
	const ask = async (page: string) => {
		const resolved: string[] = [];
		const found = await serverModuleImports(
			{
				resolve: async (specifier: string, importer?: string) => {
					resolved.push(specifier);
					return specifier === './env.ts' && !written.has(specifier)
						? null
						: { id: resolve(dirname(importer!), specifier) };
				},
			},
			join(root, page),
			['../lib/a.ts', '../lib/b.ts'].map((source) => ({
				localName: 'x',
				source,
				kind: 'named' as const,
			})),
			{ root, envDir: root, packages: new Map(), targets, sources },
		);
		return { found, resolved };
	};
	const own = ['../lib/a.ts', '../lib/b.ts'];
	expect(await ask('pages/one.tsui')).toEqual({
		found: [],
		resolved: [...own, './shared.ts', './a.ts', './env.ts', './shared.ts', './a.ts'],
	});
	expect(await ask('pages/two.tsui')).toEqual({
		found: [],
		resolved: [...own, './a.ts', './env.ts'],
	});
	written.add('./env.ts');
	await save('lib/env.ts', 'export const rows = 3;\n');
	expect((await ask('pages/three.tsui')).resolved).toEqual([...own, './a.ts', './env.ts']);
	expect((await ask('pages/four.tsui')).resolved).toEqual(own);
	await save('lib/env.ts', 'export const key = process.env.API_KEY;\n');
	expect(await ask('pages/five.tsui')).toEqual({ found: own, resolved: own });
	await save('lib/shared.ts', "import './a.ts';\n");
	expect(await ask('pages/six.tsui')).toEqual({ found: [], resolved: [...own, './a.ts'] });
});
