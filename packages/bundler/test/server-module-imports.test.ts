import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test } from 'vitest';
import { serverModuleImports } from '../src/hooks/server-module-imports.ts';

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
	const page = join(root, 'pages/index.tsrx');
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
			{ localName: 'Child', source: './Child.tsrx', kind: 'default' },
		],
		{ root, envDir: root },
	);
	expect(found.toSorted()).toEqual(['../.env', '../lib/node.ts', '../lib/through.ts']);
});
