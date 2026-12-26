import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { join } from 'pathe';
import { build } from 'vite';
import { expect, test } from 'vitest';
import { stripEmptyVitePreloadWrappers } from '../src/build/preload-cleanup.ts';

// Vite 8.4.6 writes `.then((m) => () => m.start(1))` and has its helper call the result: a clean-up
// that drops such a helper leaves code that parses, builds and never starts anything.
test.each([false, true])(
	'what a lazy import starts still runs once its wrapper is gone (minify %s)',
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
				const code = stripEmptyVitePreloadWrappers(chunk.code);
				await writeFile(join(out, chunk.fileName), code);
				if (chunk.isEntry) {
					entry = chunk.fileName;
					expect(chunk.code).toContain('vite:preloadError');
					expect(code).not.toMatch(/,\s*\[\]\)/);
				}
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
