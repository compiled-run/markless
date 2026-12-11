import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterEach, expect, test } from 'vitest';
import { projectPackageImports } from '../src/project-packages.ts';

let root = '';

afterEach(async () => {
	if (root) await rm(root, { recursive: true, force: true });
	root = '';
});

async function project(files: Record<string, string>, installed: ReadonlyArray<string>) {
	root = await mkdtemp(join(tmpdir(), 'markless-project-packages-'));
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	for (const name of installed) {
		await mkdir(join(root, 'node_modules', name), { recursive: true });
		await writeFile(join(root, 'node_modules', name, 'package.json'), JSON.stringify({ name, main: 'index.js' }));
		await writeFile(join(root, 'node_modules', name, 'index.js'), 'export {};\n');
	}
	return root;
}

test('finds the packages a .tsrx page reaches directly and through the script modules it imports', async () => {
	const app = await project(
		{
			'pages/index.tsrx': "import { chart } from 'chart-kit';\nimport { draw } from '../src/draw.ts';\nexport default function Page() @{ <p>{chart(draw)}</p>; }\n",
			'src/draw.ts': "import * as shapes from '@vector/shapes';\nexport const draw = () => import('./later');\n",
			'src/later/index.ts': "export const load = () => import('@vector/shapes/extra.js');\n",
		},
		['chart-kit', '@vector/shapes'],
	);
	expect(projectPackageImports(app, [])).toEqual(['@vector/shapes', '@vector/shapes/extra.js', 'chart-kit']);
});

test('an app that imports no package beyond Markless gets none', () => {
	const app = resolve(import.meta.dirname, '../../router/test/fixtures/many-readers-app');
	expect(projectPackageImports(app, [])).toEqual([]);
});

test('leaves out what a server module, a type import, Markless, an excluded or a missing package names', async () => {
	const app = await project(
		{
			'pages/index.tsrx': "import { save } from '../src/store.ts';\nimport type { Shape } from 'shape-types';\nimport { state } from '@markless/core';\nimport { tidy } from 'tidy-lib';\nimport { gone } from 'not-installed';\nexport default function Page() @{ <p>{save}</p>; }\n",
			'src/store.ts': "import { readFile } from 'node:fs/promises';\nimport { connect } from 'db-client';\nexport const save = readFile;\n",
		},
		['shape-types', 'db-client', 'tidy-lib'],
	);
	expect(projectPackageImports(app, ['tidy-lib'])).toEqual([]);
});

test('leaves out a package whose entry is source the dev server compiles itself', async () => {
	const app = await project(
		{
			'pages/index.tsrx': "import { Card } from 'card-kit';\nexport default function Page() @{ <Card />; }\n",
			'node_modules/card-kit/package.json': JSON.stringify({ name: 'card-kit', exports: './index.ts' }),
			'node_modules/card-kit/index.ts': "export { Card } from './card.tsrx';\n",
		},
		[],
	);
	expect(projectPackageImports(app, [])).toEqual([]);
});
