// An app that is on no disk: the host is handed its files and answers for nothing else.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'pathe';
import type { Plugin } from 'vite';
import type { BuildHost } from '../../src/build-host.ts';
import { markless, type MarklessViteOptions } from '../../src/vite/index.ts';
import { marklessSourceAliases } from '../helpers.ts';

export const root = '/markless-app-in-memory';
const repoRoot = resolve(import.meta.dirname, '../../../..');
const app: Record<string, string> = {
	'src/main.ts':
		"import { render } from '@markless/core';\nimport { App } from './app.tsui';\nrender(App, { target: document.body });\n",
	'src/app.tsui': `import { computed, state } from '@markless/core';
import { Frame } from '@acme/kit';
import { shelve } from './shelf.ts';
import { TONES } from './tones.ts';
import { Badge } from './ui.ts';
import { total } from './total.ts';

export function App() @{
	let book = state({ place: 'desk' });
	const sum = computed(async () => total());
	<main>
		@try { <p>{sum}</p> } @pending { <p>Loading</p> }
		<Badge tone={TONES.calm} />
		<Frame label="from the package" />
		<button type="button" onClick={() => shelve(book, 'shelf')}>{book.place}</button>
	</main>
}
`,
	'src/ui.ts': "export { Badge } from './badge.tsui';\n",
	'src/badge.tsui':
		'export function Badge({ tone }: { readonly tone: string }) @{\n\t<b class={tone}>badge</b>\n}\n',
	'src/tones.ts': "export const TONES = { calm: 'calm-tone' };\n",
	'src/shelf.ts':
		'export function shelve(book: { place: string }, place: string) { book.place = place; }\n',
	'src/total.ts': "import { rate } from './rate.ts';\nexport const total = () => rate();\n",
	'src/rate.ts': "export const rate = () => 'shelf';\n",
	'node_modules/@acme/kit/package.json':
		'{"name":"@acme/kit","type":"module","exports":"./index.ts","publishConfig":{"marklessShipsSource":true}}',
	'node_modules/@acme/kit/index.ts': "export { Frame } from './frame.tsui';\n",
	'node_modules/@acme/kit/frame.tsui':
		'export function Frame({ label }: { readonly label: string }) @{\n\t<i>{label}</i>\n}\n',
};

/** A host over the given files alone, noting which of them it was asked for. */
function memoryHost(files: Map<string, string>) {
	const asked = new Set<string>();
	const has = (file: string) => {
		if (files.has(file)) asked.add(file.slice(root.length + 1));
		return files.has(file);
	};
	const read = new Set<string>();
	const host: BuildHost = {
		readText: (file) => {
			if (has(file)) read.add(file.slice(root.length + 1));
			return files.get(file);
		},
		isFile: has,
		list: (folder) =>
			[...files.keys()]
				.filter((file) => dirname(file) === folder)
				.map((file) => file.slice(folder.length + 1))
				.sort(),
	};
	return { host, asked, read };
}

/** Serves the same files as modules, the way Vite's own plugins serve a disk's. */
function memoryModules(files: Map<string, string>): Plugin {
	return {
		name: 'memory-modules',
		enforce: 'pre',
		resolveId(source, importer) {
			const id = source.startsWith('@acme/kit')
				? join(root, 'node_modules/@acme/kit/index.ts')
				: source.startsWith('/src/')
					? join(root, source)
					: source.startsWith('.') && importer
						? resolve(dirname(importer.split('?')[0]!), source)
						: source;
			return files.has(id.split('?')[0]!) ? id : null;
		},
		load(id) {
			const text = files.get(id.split('?')[0]!);
			if (text === undefined || (id.includes('?') && id.endsWith('.css'))) return null;
			return id.endsWith('?raw') ? `export default ${JSON.stringify(text)}` : text;
		},
	};
}

export function appInMemory() {
	if (existsSync(root)) throw new Error(`${root} is on this disk`);
	const files = new Map(Object.entries(app).map(([file, text]) => [join(root, file), text]));
	const { host, asked, read } = memoryHost(files);
	const options = { executionLog: 'never', compileCache: false, host } as MarklessViteOptions;
	const config = {
		root,
		configFile: false as const,
		logLevel: 'silent' as const,
		plugins: [memoryModules(files), markless(options)],
		resolve: { alias: marklessSourceAliases(repoRoot) },
	};
	return { files, asked, read, config };
}
