import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import type { TransformPluginContext } from 'rolldown';
import { afterEach, expect, test } from 'vitest';
import { scriptRenderedExportsOf } from '../src/hooks/script-rendered-exports.ts';

const roots: string[] = [];
afterEach(() =>
	Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true }))),
);

// A plugin context over files on disk: each module imports the files its `imports` names, resolved relative to it.
async function graph(
	files: Record<string, { readonly code: string; readonly imports?: readonly string[] }>,
) {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-script-rendered-')));
	roots.push(root);
	for (const [name, file] of Object.entries(files)) await writeFile(join(root, name), file.code);
	const context = {
		getModuleIds: () =>
			Object.keys(files)
				.map((name) => join(root, name))
				[Symbol.iterator](),
		getModuleInfo: (id: string) => {
			const file = files[id.slice(root.length + 1)];
			return file
				? {
						importedIds: (file.imports ?? []).map((name) => join(root, name)),
						dynamicallyImportedIds: [],
					}
				: null;
		},
		resolve: async (specifier: string) =>
			specifier.startsWith('./')
				? { id: join(root, specifier.slice(2)), external: false }
				: null,
	} as unknown as TransformPluginContext;
	return {
		root,
		read: (name: string) => scriptRenderedExportsOf(context, join(root, name), new Map()),
	};
}

test('reads the exports script code renders from a .tsrx file, through a named or a namespace import', async () => {
	const { read } = await graph({
		'main.ts': {
			code: "import { render } from '@markless/core';\nimport { Counter } from './page.tsrx';\nawait render(Counter, { target: document.body });\n",
			imports: ['page.tsrx'],
		},
		'second.ts': {
			code: "import { render } from '@markless/core';\nimport * as page from './page.tsrx';\nrender(page.Panel, { target: document.body });\n",
			imports: ['page.tsrx'],
		},
		'page.tsrx': { code: 'export function Counter() @{ <p /> }\n' },
	});

	expect(await read('page.tsrx')).toEqual(['Counter', 'Panel']);
});

test('a re-export, a .tsrx importer and an import of another file name no rendered export', async () => {
	const { read } = await graph({
		'barrel.ts': { code: "export { Counter } from './page.tsrx';\n", imports: ['page.tsrx'] },
		'composer.tsrx': {
			code: "import { Counter } from './page.tsrx';\nexport function Shell() @{ <Counter /> }\n",
			imports: ['page.tsrx'],
		},
		'main.ts': {
			code: "import { render } from '@markless/core';\nimport { Other } from './other.tsrx';\nrender(Other, { target: document.body });\n",
			imports: ['other.tsrx'],
		},
		'page.tsrx': { code: 'export function Counter() @{ <p /> }\n' },
		'other.tsrx': { code: 'export function Other() @{ <p /> }\n' },
	});

	expect(await read('page.tsrx')).toBeUndefined();
	expect(await read('other.tsrx')).toEqual(['Other']);
});
