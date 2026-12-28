import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { join } from 'pathe';
import { build, type Plugin, type ResolvedConfig } from 'vite';
import { expect, test } from 'vitest';
import { noPreloadHelper } from '../src/vite/no-preload-helper.ts';

// Vite 8.4.6 writes `.then((m) => () => m.start(1))` and has its preload helper call the result, so a build that
// takes the helper out afterwards parses, builds and never starts anything.
test.each([false, true])(
	'what a lazy import starts runs without the preload helper (minify %s)',
	async (minify) => {
		const root = await mkdtemp(join(tmpdir(), 'markless-preload-run-'));
		try {
			await writeFile(
				join(root, 'form.js'),
				'export const start = (n) => `started ${n}`; export const other = 1;',
			);
			await writeFile(
				join(root, 'main.js'),
				[
					"export const arrow = () => import('./form.js').then((m) => m.start(1));",
					"export const block = () => import('./form.js').then((m) => { const n = 2; return m.start(n); });",
					"export const plain = () => import('./form.js').then(function (m) { return m.start(3); });",
					"export const awaited = async () => (await import('./form.js')).start(4);",
					"export const chained = () => import('./form.js').then((m) => m.start(5)).then((s) => `${s}!`);",
					"export const returnsFunction = () => import('./form.js').then((m) => () => m.start(6));",
				].join('\n'),
			);
			const result = await build({
				root,
				configFile: false,
				logLevel: 'silent',
				plugins: [noPreloadHelper()],
				build: {
					write: false,
					minify,
					modulePreload: { polyfill: false },
					rolldownOptions: {
						input: join(root, 'main.js'),
						preserveEntrySignatures: 'strict',
					},
				},
			});
			if (!('output' in result)) throw new Error('expected one build output');
			const out = join(root, 'out');
			await mkdir(join(out, 'assets'), { recursive: true });
			await writeFile(join(out, 'package.json'), '{"type":"module"}');
			let entry = '';
			for (const chunk of result.output) {
				if (chunk.type !== 'chunk') continue;
				await writeFile(join(out, chunk.fileName), chunk.code);
				expect(chunk.code).not.toContain('vite:preloadError');
				if (chunk.isEntry) entry = chunk.fileName;
			}
			const main = await import(/* @vite-ignore */ pathToFileURL(join(out, entry)).href);
			expect(
				await Promise.all([
					main.arrow(),
					main.block(),
					main.plain(),
					main.awaited(),
					main.chained(),
				]),
			).toEqual(['started 1', 'started 2', 'started 3', 'started 4', 'started 5!']);
			expect((await main.returnsFunction())()).toBe('started 6');
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	},
);

const WRITER = 'native:import-analysis-build';

test('a Vite without the plugin that writes the helper stops the build', async () => {
	await expect(
		buildWith((config) => {
			const plugins: Plugin[] = config.plugins.filter((plugin) => plugin.name !== WRITER);
			Object.assign(config, { plugins });
		}),
	).rejects.toThrow(`Vite 9.9.9: this Vite has no plugin named "${WRITER}"`);
});

test('a Vite that writes the helper all the same stops the build', async () => {
	await expect(
		buildWith((config) => {
			const writer = config.plugins.find((plugin) => plugin.name === WRITER)!;
			const applies = writer.applyToEnvironment!;
			const client = (environment: Parameters<typeof applies>[0]) =>
				Object.create(environment, {
					config: { value: Object.create(environment.config, { consumer: { value: 'client' } }) },
				});
			writer.applyToEnvironment = (environment) => applies.call(writer, client(environment));
		}),
	).rejects.toThrow('Vite 9.9.9: it still wrapped');
});

// A build under a Vite whose resolved config `change` turned into another version's.
async function buildWith(change: (config: ResolvedConfig) => void): Promise<void> {
	const main = "export const open = () => import('virtual:form');";
	await build({
		configFile: false,
		logLevel: 'silent',
		plugins: [
			{ name: 'other-vite', enforce: 'pre', configResolved: change },
			{
				name: 'modules',
				resolveId: (id) => (id.startsWith('virtual:') ? `\0${id}` : undefined),
				load: (id) =>
					id === '\0virtual:main' ? main : id === '\0virtual:form' ? 'export const a = 1;' : undefined,
			},
			noPreloadHelper('9.9.9'),
		],
		build: { write: false, rolldownOptions: { input: 'virtual:main' } },
	});
}
