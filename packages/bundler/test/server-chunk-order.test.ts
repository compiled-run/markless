import { mkdtemp, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'pathe';
import { build as viteBuild, type Plugin, type Rollup } from 'vite';
import { expect, test } from 'vitest';
import { MARKLESS_SERVER_CHUNK_MAX_BYTES } from '../src/build/chunking.ts';
import { marklessServer } from '../src/rolldown.ts';

const root = '/workspace/server-chunk-order';
// Two modules each over half the cap, so the shared group must split between them.
const padding = (letter: string) => letter.repeat(Math.ceil(MARKLESS_SERVER_CHUNK_MAX_BYTES * 0.6));
const messages = `${root}/a-core/messages.ts`;
const labels = `${root}/z-labels/panel-labels.ts`;
const pageFiles = [`${root}/home.tsui`, `${root}/about.tsui`];

const pageSource = `import Panel from './a-core/Panel.tsui';
export default function Page() @{ <main><Panel /></main> }`;

// Rolldown splits an oversized group by module path, so the panel and the state it reads land on one side and the labels on the other.
const sources: Record<string, string> = {
	[pageFiles[0]!]: pageSource,
	[pageFiles[1]!]: pageSource,
	[`${root}/a-core/Panel.tsui`]: `import { panelTitle, panelText } from '../z-labels/panel-labels.ts';
import { messageText } from './messages.ts';
export default function Panel() @{
	<section><h2>{panelTitle}</h2><p>{panelText.length + messageText.length}</p></section>
}`,
	[messages]: `var sites = new WeakMap();
const site = {};
export const messageText = '${padding('m')}';
export function msg(text) {
	sites.set(site, [...(sites.get(site) ?? []), text]);
	return text;
}`,
	[labels]: `import { msg } from '../a-core/messages.ts';
export const panelTitle = msg('Panel title');
export const panelText = '${padding('p')}';`,
};

const fixture: Plugin = {
	name: 'server-chunk-order-fixture',
	resolveId(id, importer) {
		if (id in sources) return id;
		const candidate = importer && id.startsWith('.') ? resolve(importer, '..', id) : null;
		return candidate && candidate in sources ? candidate : null;
	},
	load(id) {
		return sources[id] ?? null;
	},
};

function importCycle(chunks: readonly Rollup.OutputChunk[]): string[] | undefined {
	const imports = new Map(chunks.map((chunk) => [chunk.fileName, chunk.imports]));
	const done = new Set<string>();
	const path: string[] = [];
	const visit = (name: string): string[] | undefined => {
		const open = path.indexOf(name);
		if (open !== -1) return [...path.slice(open), name];
		if (done.has(name)) return undefined;
		path.push(name);
		for (const next of imports.get(name) ?? []) {
			const cycle = visit(next);
			if (cycle) return cycle;
		}
		path.pop();
		done.add(name);
		return undefined;
	};
	for (const name of imports.keys()) {
		const cycle = visit(name);
		if (cycle) return cycle;
	}
	return undefined;
}

// agent-chat: T3 Code's top-level msg() calls ran before gt-i18n's `var sites = new WeakMap()` in the other half of a split group, so every page returned 500.
test('a server build whose shared group splits into chunks that import each other still runs modules in source order', async () => {
	const outDir = await mkdtemp(resolve(import.meta.dirname, '.server-chunk-order-'));
	let strictExecutionOrder: boolean | undefined;
	try {
		const result = await viteBuild({
			configFile: false,
			root: resolve(import.meta.dirname, '..'),
			logLevel: 'silent',
			plugins: [
				fixture,
				marklessServer({ executionLog: 'never' }),
				{
					name: 'server-chunk-order-output-options',
					outputOptions(options) {
						strictExecutionOrder = options.strictExecutionOrder;
						return null;
					},
				},
			],
			build: {
				ssr: true,
				rollupOptions: { input: pageFiles },
				outDir,
				emptyOutDir: false,
				minify: false,
				target: 'es2022',
			},
		});
		const chunks = (Array.isArray(result) ? result : [result])
			.flatMap((item) => (item as Rollup.RollupOutput).output)
			.filter((item): item is Rollup.OutputChunk => item.type === 'chunk');
		const holder = (id: string) =>
			chunks.find((chunk) => chunk.moduleIds.includes(id))?.fileName;
		expect(holder(messages)).toBeDefined();
		expect(holder(labels)).toBeDefined();
		expect(holder(messages)).not.toBe(holder(labels));

		const cycle = importCycle(chunks);
		expect(
			cycle === undefined || strictExecutionOrder === true,
			`server chunks import each other without strict execution order: ${cycle?.join(' -> ')}`,
		).toBe(true);

		for (const entry of chunks.filter((chunk) => chunk.isEntry)) {
			const page = (await import(pathToFileURL(resolve(outDir, entry.fileName)).href)) as {
				default: { renderSsr(): Promise<{ readonly html: string }> };
			};
			const { html } = await page.default.renderSsr();
			expect(html).toContain('<h2>Panel title</h2>');
		}
	} finally {
		await rm(outDir, { recursive: true, force: true });
	}
}, 180_000);
