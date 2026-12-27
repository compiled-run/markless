import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import type { TransformPluginContext } from 'rolldown';
import { afterEach, expect, test } from 'vitest';
import { resolvePageScript, scriptRenderedExportsOf } from '../src/hooks/script-rendered-exports.ts';
import { createModuleSources } from '../src/module-sources.ts';
import { runtimeHost } from '../src/runtime-host.ts';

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
		context,
		read: (name: string) => scriptRenderedExportsOf(context, createModuleSources(runtimeHost), join(root, name), { entries: [], imports: new Map(), componentPages: new Map() }),
	};
}

test('reads the exports script code renders from a .tsui file, through a named or a namespace import', async () => {
	const { read } = await graph({
		'main.ts': {
			code: "import { render } from '@markless/core';\nimport { Counter } from './page.tsui';\nawait render(Counter, { target: document.body });\n",
			imports: ['page.tsui'],
		},
		'second.ts': {
			code: "import { render } from '@markless/core';\nimport * as page from './page.tsui';\nrender(page.Panel, { target: document.body });\n",
			imports: ['page.tsui'],
		},
		'page.tsui': { code: 'export function Counter() @{ <p /> }\n' },
	});

	expect(await read('page.tsui')).toEqual(['Counter', 'Panel']);
});

test('a re-export, a .tsui importer and an import of another file name no rendered export', async () => {
	const { read } = await graph({
		'barrel.ts': { code: "export { Counter } from './page.tsui';\n", imports: ['page.tsui'] },
		'composer.tsui': {
			code: "import { Counter } from './page.tsui';\nexport function Shell() @{ <Counter /> }\n",
			imports: ['page.tsui'],
		},
		'main.ts': {
			code: "import { render } from '@markless/core';\nimport { Other } from './other.tsui';\nrender(Other, { target: document.body });\n",
			imports: ['other.tsui'],
		},
		'page.tsui': { code: 'export function Counter() @{ <p /> }\n' },
		'other.tsui': { code: 'export function Other() @{ <p /> }\n' },
	});

	expect(await read('page.tsui')).toBeUndefined();
	expect(await read('other.tsui')).toEqual(['Other']);
});

test('counts the scripts an HTML entry names before the build has loaded them', async () => {
	const script = (name: string) => ({
		code: `import { render } from '@markless/core';\nimport { ${name} } from './parts.tsui';\nrender(${name}, { target: document.body });\n`,
	});
	const { root, context } = await graph({
		'index.html': { code: '' },
		'first.ts': script('First'),
		'boot.ts': { code: "import './second.ts';\n" },
		'second.ts': script('Second'),
		'parts.tsui': { code: 'export function First() @{ <p /> }\nexport function Second() @{ <p /> }\n' },
	});
	const early = {
		...context,
		getModuleIds: () => [][Symbol.iterator](),
		resolve: async (specifier: string) => ({
			id: specifier.startsWith('./') ? join(root, specifier.slice(2)) : specifier,
			external: false,
		}),
		load: async () => ({
			importedIds: [join(root, 'first.ts'), join(root, 'boot.ts')],
			dynamicallyImportedIds: [],
		}),
	} as unknown as TransformPluginContext;
	expect(
		await scriptRenderedExportsOf(early, createModuleSources(runtimeHost), join(root, 'parts.tsui'), {
			entries: [join(root, 'index.html')],
			imports: new Map(),
			componentPages: new Map(),
		}),
	).toEqual(['First', 'Second']);
});

test('a page that names a component in a script tag is not waited for, since the page waits for that component', async () => {
	const { root, context } = await graph({
		'index.html': { code: '' },
		'page.tsui': { code: 'export function Page() @{ <p /> }\n' },
	});
	const page = join(root, 'index.html');
	const scripts = { entries: ['./index.html'], imports: new Map(), componentPages: new Map() };
	const waiting = { ...context, load: () => new Promise(() => {}) } as unknown as TransformPluginContext;
	const read = scriptRenderedExportsOf(waiting, createModuleSources(runtimeHost), join(root, 'page.tsui'), scripts);
	await resolvePageScript(waiting, './page.tsui', page, scripts);
	expect(await read).toBeUndefined();
});
