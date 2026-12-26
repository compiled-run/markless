import { expect, test } from 'vitest';
import { createProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';
import { findOldNames, findYukuUses, type Manifest } from './tsui-only.ts';

async function found(input: {
	readonly tracked?: readonly string[];
	readonly manifests?: readonly Manifest[];
	readonly installed?: readonly string[];
	readonly modules?: Record<string, string>;
}) {
	const files = new Map(Object.entries(input.modules ?? {}));
	const names = findOldNames({
		tracked: input.tracked ?? [],
		manifests: input.manifests ?? [],
		installed: input.installed ?? [],
		graph: await createProjectGraph({ files, tracked: new Set(files.keys()), packages: [] }),
	});
	return names.map(({ file, detail }) => `${file} ${detail}`);
}

test('a tracked .tsrx file fails, one of another framework does not', async () => {
	expect(
		await found({
			tracked: [
				'website/pages/a.tsrx',
				'website/pages/a.tsui',
				'website/tooling/tsrx-docs.ts',
				'demos/interaction-benchmark/apps/octane/src/App.tsrx',
				'demos/interaction-benchmark/apps/ripple/src/App.tsrx',
			],
		}),
	).toEqual(['website/pages/a.tsrx ends in .tsrx']);
});

test('an @tsrx package fails in every kind of dependency, under another name, and when only the lockfile has it', async () => {
	const octane = 'demos/interaction-benchmark/apps/octane/package.json';
	expect(
		await found({
			manifests: [
				{ file: 'a/package.json', fields: { devDependencies: { '@tsrx/yuku': '0.9.0' } } },
				{
					file: 'b/package.json',
					fields: { dependencies: { oxfmt: 'npm:@tsrx/oxc@0.26.0', yuku: '^0.30.2' } },
				},
				{ file: octane, fields: { devDependencies: { '@tsrx/yuku': '0.9.0' } } },
			],
			installed: ['@tsrx/oxc@0.26.0', '@markless/oxc@0.27.0'],
		}),
	).toEqual([
		'a/package.json devDependencies lists @tsrx/yuku (0.9.0)',
		'b/package.json dependencies lists oxfmt (npm:@tsrx/oxc@0.26.0)',
		'pnpm-lock.yaml installs @tsrx/oxc@0.26.0',
	]);
});

test('an import or re-export of a .tsrx file or an @tsrx package fails, a string that names one does not', async () => {
	expect(
		await found({
			modules: {
				'a.ts': "import type { Node } from '@tsrx/yuku';\nexport * from './b.tsrx';\nconst c = () => import('./c.tsrx?raw');\n",
				'd.ts': "import './d.tsui';\nexport const old = 'x.tsrx from @tsrx/yuku';\n",
			},
		}),
	).toEqual([
		"a.ts imports '@tsrx/yuku'",
		"a.ts imports './c.tsrx?raw'",
		"a.ts imports './b.tsrx'",
	]);
});

test('yuku listed or imported directly fails, through @markless/yuku it does not', async () => {
	const files = new Map([
		['a.ts', "import type { Node } from 'yuku';\nexport { is } from 'yuku/utils';\n"],
		['b.ts', "const load = () => import('yuku');\n"],
		[
			'c.ts',
			"import { walk } from '@markless/yuku/yuku';\nimport { is } from '@markless/yuku/yuku/utils';\nimport { parse } from 'yuku-css';\nexport const name = 'yuku';\n",
		],
	]);
	const uses = findYukuUses({
		manifests: [
			{ file: 'a/package.json', fields: { devDependencies: { yuku: '^0.30.2' } } },
			{ file: 'b/package.json', fields: { dependencies: { parser: 'npm:yuku@0.30.2' } } },
			{
				file: 'c/package.json',
				fields: { dependencies: { '@markless/yuku': '0.11.0', 'yuku-css': '0.2.0' } },
			},
		],
		graph: await createProjectGraph({ files, tracked: new Set(files.keys()), packages: [] }),
	});
	expect(uses.map(({ file, detail }) => `${file} ${detail}`)).toEqual([
		'a/package.json devDependencies lists yuku (^0.30.2)',
		'b/package.json dependencies lists parser (npm:yuku@0.30.2)',
		"a.ts imports 'yuku'",
		"a.ts imports 'yuku/utils'",
		"b.ts imports 'yuku'",
	]);
});
