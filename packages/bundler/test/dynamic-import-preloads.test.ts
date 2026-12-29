import { parseSync } from 'rolldown/utils';
import { describe, expect, test } from 'vitest';
import {
	PRELOAD_DEPENDENCIES,
	preloadDynamicImportDependencies,
	type DynamicImportPreloadChunk,
} from '../src/build/dynamic-import-preloads.ts';

const chunk = (
	fileName: string,
	code: string,
	imports: string[] = [],
	moduleId = '/app/node_modules/@markless/web/src/runtime.ts',
): DynamicImportPreloadChunk => ({ fileName, code, imports, moduleIds: [moduleId] });

describe('preloadDynamicImportDependencies', () => {
	test('an import() of an authored module names its static imports the importer has not loaded', () => {
		const page = chunk(
			'build/page.js',
			'import"./runtime.js";export const go=()=>import("./engine.js");',
			['build/runtime.js'],
		);
		const chunks = [
			page,
			chunk('build/runtime.js', 'export const r=1;'),
			chunk(
				'build/engine.js',
				'import"./shared.js";import"./runtime.js";',
				['build/shared.js', 'build/runtime.js'],
				'/app/lib/engine.ts',
			),
			chunk('build/shared.js', 'import"./deeper.js";', ['build/deeper.js']),
			chunk('build/deeper.js', 'export const d=1;'),
		];
		preloadDynamicImportDependencies(chunks);
		expect(page.code).toContain(
			`${PRELOAD_DEPENDENCIES}(import("./engine.js"),["./deeper.js","./shared.js"])`,
		);
		expect(page.code).toContain(`function ${PRELOAD_DEPENDENCIES}(`);
	});

	test('the helper takes a name no binding in the chunk declares or shadows', () => {
		const page = chunk(
			'build/page.js',
			`const ${PRELOAD_DEPENDENCIES}=0;export const go=(${PRELOAD_DEPENDENCIES}1)=>import("./engine.js");`,
		);
		const chunks = [
			page,
			chunk(
				'build/engine.js',
				'import"./shared.js";',
				['build/shared.js'],
				'/app/lib/engine.ts',
			),
			chunk('build/shared.js', 'export const s=1;'),
		];
		preloadDynamicImportDependencies(chunks);
		const helper = `${PRELOAD_DEPENDENCIES}2`;
		expect(page.code).toContain(`${helper}(import("./engine.js"),["./shared.js"])`);
		expect(page.code).toContain(`function ${helper}(`);
		expect(parseSync('page.js', page.code).errors).toEqual([]);
	});

	test.each([
		['let b;on?(b=()=>', '):0;'],
		['let b;on?(b=()=>', ',b()):f();'],
	])('an import() assigned in parentheses is wrapped once: %s…%s', (before, after) => {
		const page = chunk('build/page.js', `${before}import("./engine.js")${after}`);
		preloadDynamicImportDependencies([
			page,
			chunk('build/engine.js', 'import"./shared.js";', ['build/shared.js'], '/app/lib/engine.ts'),
			chunk('build/shared.js', 'export const s=1;'),
		]);
		expect(page.code.split('\n')[0]).toBe(
			`${before}${PRELOAD_DEPENDENCIES}(import("./engine.js"),["./shared.js"])${after}`,
		);
	});

	test('a dependency whose file name starts with a dot is named with ./ in front', () => {
		const page = chunk('build/page.js', 'export const go=()=>import("./engine.js");');
		const chunks = [
			page,
			chunk(
				'build/engine.js',
				'import"./.shared.js";',
				['build/.shared.js'],
				'/app/lib/engine.ts',
			),
			chunk('build/.shared.js', 'export const s=1;'),
		];
		preloadDynamicImportDependencies(chunks);
		expect(page.code).toContain('(import("./engine.js"),["./.shared.js"])');
	});

	test('a chunk that binds a global the helper reads keeps its bytes', () => {
		for (const binding of [
			'class globalThis{}',
			'const {globalThis}=o',
			'function f(...[globalThis]){}',
			'import{x as globalThis}from"./s.js"',
		]) {
			const page = chunk(
				'build/page.js',
				`${binding};export const go=()=>import("./engine.js");`,
			);
			const chunks = [
				page,
				chunk(
					'build/engine.js',
					'import"./shared.js";',
					['build/shared.js'],
					'/app/lib/engine.ts',
				),
				chunk('build/shared.js', 'export const s=1;'),
			];
			const before = page.code;
			preloadDynamicImportDependencies(chunks);
			expect(page.code).toBe(before);
		}
	});

	test('a chunk the document already preloads gets no second link, and nothing is kept on globalThis', () => {
		const page = chunk('build/page.js', 'export const go=()=>import("./engine.js");');
		preloadDynamicImportDependencies([
			page,
			chunk(
				'build/engine.js',
				'import"./shared.js";import"./sent.js";',
				['build/shared.js', 'build/sent.js'],
				'/app/lib/engine.ts',
			),
			chunk('build/shared.js', 'export const s=1;'),
			chunk('build/sent.js', 'export const t=1;'),
		]);
		const links = [{ href: 'https://app.test/build/sent.js' }];
		const document = {
			querySelectorAll: () => links,
			createElement: () => ({ href: '' }),
			head: { appendChild: (link: { href: string }) => links.push(link) },
		};
		const scope = { document };
		const preload = new Function(
			'globalThis',
			'resolve',
			`${page.code.split('\n').at(-1)!.replaceAll('import.meta.resolve', 'resolve')};return ${PRELOAD_DEPENDENCIES}`,
		)(scope, (path: string) => new URL(path, 'https://app.test/build/page.js').href);
		for (let press = 0; press < 2; press++)
			expect(preload('loading', ['./sent.js', './shared.js'])).toBe('loading');
		expect(links.map((link) => link.href)).toEqual([
			'https://app.test/build/sent.js',
			'https://app.test/build/shared.js',
		]);
		expect(Object.keys(scope)).toEqual(['document']);
	});

	test('chunks whose import() needs nothing new, or loads framework code, keep their bytes', () => {
		const sources = [
			chunk(
				'build/page.js',
				'import"./runtime.js";export const go=()=>import("./lazy.js");export const resume=()=>import("./resume.js");',
				['build/runtime.js'],
			),
			chunk('build/runtime.js', 'export const r=1;'),
			chunk(
				'build/lazy.js',
				'import"./runtime.js";export const l=1;',
				['build/runtime.js'],
				'/app/lib/lazy.ts',
			),
			chunk(
				'build/resume.js',
				'import"./shared.js";',
				['build/shared.js'],
				'\0virtual:markless:resume:/app/pages/index.tsui',
			),
			chunk('build/shared.js', 'export const s=1;'),
		];
		const before = sources.map((source) => source.code);
		preloadDynamicImportDependencies(sources);
		expect(sources.map((source) => source.code)).toEqual(before);
	});
});
