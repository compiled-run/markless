
import { describe, expect, test } from 'vitest';
import {
	MARKLESS_CHUNK_SPECIFIER_PREFIX,
	MARKLESS_IMPORT_MAP_ASSET,
	importMapScript,
	insertImportMapScript,
	renameChunksToContentHashes,
	specifyChunkReferences,
	staleContentHashNames,
	unmappedChunkSpecifiers,
} from '../src/build/content-hash-names.ts';
import { collapseLazyModuleFacades } from '../src/build/lazy-module-facades.ts';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';

type TestChunk = {
	type: 'chunk';
	fileName: string;
	preliminaryFileName: string;
	name: string;
	facadeModuleId: string | null;
	code: string;
	imports: string[];
	dynamicImports: string[];
	moduleIds: string[];
};

const publicPath = (fileName: string) => `/docs/${fileName}`;

function chunk(fileName: string, placeholder: string, name: string, code: string): TestChunk {
	return {
		type: 'chunk',
		fileName,
		preliminaryFileName: fileName.replace(/chunk-[\w-]{8}/, `chunk-${placeholder}`),
		name,
		facadeModuleId: null,
		code,
		imports: [],
		dynamicImports: [],
		moduleIds: [`/app/${name}.js`],
	};
}

// The importer names the runtime four ways: static import, dynamic import, a resolver-table string, and a public URL inside JSON.
function appBundle(runtimeName: string, runtimeCode: string, unrelated = false) {
	const runtime = runtimeName.slice('build/'.length);
	return {
		'build/chunk-APP00000.js': chunk(
			'build/chunk-APP00000.js',
			'!~{001}~',
			'app',
			[
				`import{run}from"./${runtime}";`,
				`const table=["./${runtime}"];`,
				'const load=()=>import(`./' + runtime + '`);',
				`const json='[\\"/docs/build/${runtime}\\"]';`,
				unrelated ? `export const unrelated="/elsewhere/build/${runtime}";` : '',
				'export{run,table,load,json};',
			].join(''),
		),
		[runtimeName]: chunk(runtimeName, '!~{002}~', 'runtime', runtimeCode),
	};
}

async function build(bundle: Record<string, TestChunk>) {
	const specifiers = await specifyChunkReferences(bundle, { publicPath, root: '/app' });
	await renameChunksToContentHashes(bundle);
	return specifiers.importMap();
}

const byName = (bundle: Record<string, TestChunk>, name: string) =>
	Object.values(bundle).find((item) => item.name === name)!;

describe('chunks import each other through the import map', () => {
	test('a changed chunk renames only itself; its importer keeps its bytes and name', async () => {
		const before = appBundle('build/chunk-RUNTIME1.js', 'export const run=()=>1;');
		const after = appBundle('build/chunk-RUNTIME2.js', 'export const run=()=>2;');
		const beforeMap = await build(before);
		const afterMap = await build(after);

		expect(byName(after, 'runtime').fileName).not.toBe(byName(before, 'runtime').fileName);
		expect(byName(after, 'app').code).toBe(byName(before, 'app').code);
		expect(byName(after, 'app').fileName).toBe(byName(before, 'app').fileName);
		expect(Object.keys(afterMap.imports)).toEqual(Object.keys(beforeMap.imports));
		expect(Object.values(afterMap.imports)).toEqual([
			publicPath(byName(after, 'runtime').fileName),
		]);
		expect(await staleContentHashNames(after)).toEqual([]);
	});

	test("a new chunk leaves every other chunk's specifier key alone", async () => {
		const keyOf = (
			map: { imports: Record<string, string> },
			bundle: Record<string, TestChunk>,
		) =>
			Object.entries(map.imports).find(
				([, url]) => url === publicPath(byName(bundle, 'runtime').fileName),
			)![0];
		const before = appBundle('build/chunk-RUNTIME1.js', 'export const run=()=>1;');
		const after: Record<string, TestChunk> = {
			'build/chunk-AAAAAAAA.js': chunk(
				'build/chunk-AAAAAAAA.js',
				'!~{003}~',
				'added',
				'import{run}from"./chunk-RUNTIME1.js";export{run};',
			),
			...appBundle('build/chunk-RUNTIME1.js', 'export const run=()=>1;'),
		};
		expect(keyOf(await build(after), after)).toBe(keyOf(await build(before), before));
		expect(byName(after, 'app').code).toBe(byName(before, 'app').code);
	});

	test('two apps give the same chunk different specifiers, so one document can map both', async () => {
		const keys = async (app?: string) => {
			const bundle = appBundle('build/chunk-RUNTIME1.js', 'export const run=()=>1;');
			const specifiers = await specifyChunkReferences(bundle, { publicPath, root: '/app', app });
			return Object.keys(specifiers.importMap().imports);
		};
		const unnamed = await keys();
		expect(await keys('')).toEqual(unnamed);
		expect(await keys('@acme/shop')).toEqual(await keys('@acme/shop'));
		expect(await keys('@acme/shop')).not.toEqual(await keys('@acme/widget'));
		expect(await keys('@acme/shop')).not.toEqual(unnamed);
	});

	test('every chunk-name shape that resolves to the target becomes its specifier; other strings stay', async () => {
		const bundle = appBundle('build/chunk-RUNTIME1.js', 'export const run=()=>1;', true);
		const { imports } = await build(bundle);
		const [specifier] = Object.keys(imports);
		const code = byName(bundle, 'app').code;

		expect(specifier).toMatch(new RegExp(`^${MARKLESS_CHUNK_SPECIFIER_PREFIX}[\\w-]{8}$`));
		expect(code).toContain(`from"${specifier}"`);
		expect(code).toContain(`["${specifier}"]`);
		expect(code).toContain('import(`' + specifier + '`)');
		expect(code).toContain(`'[\\"${specifier}\\"]'`);
		expect(code).toContain(`"/elsewhere/build/${byName(bundle, 'runtime').fileName.slice(6)}"`);
	});

	test('the fail-closed check names specifiers the emitted map does not resolve', async () => {
		const bundle: Record<string, unknown> = appBundle(
			'build/chunk-RUNTIME1.js',
			'export const run=()=>1;',
		);
		const map = await build(bundle as Record<string, TestChunk>);
		const asset = {
			type: 'asset',
			fileName: MARKLESS_IMPORT_MAP_ASSET,
			source: JSON.stringify(map),
		};
		bundle[MARKLESS_IMPORT_MAP_ASSET] = asset;
		expect(unmappedChunkSpecifiers(bundle)).toEqual([]);

		asset.source = JSON.stringify({ imports: {} });
		expect(unmappedChunkSpecifiers(bundle)).toEqual(Object.keys(map.imports));
	});
});

describe('import map placement', () => {
	test('the map follows <meta charset> and precedes every module preload', () => {
		const script = '<script type="importmap">{"imports":{}}</script>';
		expect(
			insertImportMapScript(
				'<html><head><meta charset="utf-8"></meta><link rel="modulepreload" href="/a.js"></head></html>',
				script,
			),
		).toBe(
			`<html><head><meta charset="utf-8"></meta>${script}<link rel="modulepreload" href="/a.js"></head></html>`,
		);
		expect(
			insertImportMapScript(
				'<html><head><script type="module" src="/a.js"></script></head></html>',
				script,
			),
		).toBe(`<html><head>${script}<script type="module" src="/a.js"></script></head></html>`);
	});
});

describe('the pack registry behind the import map', () => {
	test('a pack loaded through its mapped specifier answers a later load from the registry', async () => {
		const chunk = (name: string, code: string, imports: string[], exports: string[]) => ({
			type: 'chunk' as const,
			fileName: `build/chunk-${name}.js`,
			preliminaryFileName: `build/chunk-!~{${name.slice(0, 3)}}~.js`,
			name: name.toLowerCase(),
			facadeModuleId: null,
			code,
			imports,
			dynamicImports: [] as string[],
			moduleIds:
				name.startsWith('FIRST') || name.startsWith('OTHER') ? [] : [`/app/${name}.js`],
			exports,
		});
		const bundle: Record<string, ReturnType<typeof chunk>> = {
			'build/chunk-ENTRY000.js': {
				...chunk(
					'ENTRY000',
					'export const first=()=>import("./chunk-FIRST000.js");export const other=()=>import("./chunk-OTHER000.js");',
					[],
					['first', 'other'],
				),
				dynamicImports: ['build/chunk-FIRST000.js', 'build/chunk-OTHER000.js'],
			},
			'build/chunk-PACKS000.js': chunk(
				'PACKS000',
				'let a,b;function startA(){a=1}function startB(){b=2}export{startA,startB,a,b};',
				[],
				['startA', 'startB', 'a', 'b'],
			),
			'build/chunk-FIRST000.js': chunk(
				'FIRST000',
				'import{startA as s,a as v}from"./chunk-PACKS000.js";s();export{v as value};',
				['build/chunk-PACKS000.js'],
				['value'],
			),
			'build/chunk-OTHER000.js': chunk(
				'OTHER000',
				'import{startB as s,b as v}from"./chunk-PACKS000.js";s();export{v as value};',
				['build/chunk-PACKS000.js'],
				['value'],
			),
		};
		collapseLazyModuleFacades(bundle);
		const specifiers = await specifyChunkReferences(bundle, {
			publicPath: (file) => `/${file}`,
		});
		await renameChunksToContentHashes(bundle);
		const { imports } = specifiers.importMap();
		const entry = Object.values(bundle).find((item) => item.name === 'entry000')!;
		const pack = Object.values(bundle).find((item) => item.name === 'packs000')!;
		const [specifier] = Object.entries(imports).find(([, url]) => url === `/${pack.fileName}`)!;
		expect(entry.code).toContain(`__marklessPackLoad("${specifier}"`);
		expect(entry.code).not.toMatch(/chunk-[\w-]+\.js/);

		const origin = 'http://markless-import-map.test';
		const browser = await launchBrowser();
		try {
			const page = await browser.newPage();
			// A module script, so import.meta.resolve runs against the document's import map.
			const probe = [
				`const entry=await import(${JSON.stringify(`/${entry.fileName}`)});`,
				'const first=await entry.first();',
				'const registry=globalThis.__marklessPacks;',
				`const resolved=import.meta.resolve(${JSON.stringify(specifier)});`,
				'const packs=registry[resolved];let answered=0;',
				'for(const name of Object.keys(packs)){const load=packs[name];packs[name]=()=>(answered++,load())}',
				'const other=await entry.other();',
				'globalThis.proof={keys:Object.keys(registry),resolved,answered,first:first.value,other:other.value};',
			].join('');
			await page.route(`${origin}/**`, (route) => {
				const path = new URL(route.request().url()).pathname;
				const served = Object.values(bundle).find((item) => `/${item.fileName}` === path);
				return path === '/'
					? route.fulfill({
							contentType: 'text/html',
							body: `<!doctype html><html><head><meta charset="utf-8">${importMapScript({ imports })}<script type="module">${probe}</script></head><body></body></html>`,
						})
					: served
						? route.fulfill({ contentType: 'text/javascript', body: served.code })
						: route.fulfill({ status: 404 });
			});
			await page.goto(`${origin}/`);
			const proof = await (
				await page.waitForFunction(() => (globalThis as { proof?: unknown }).proof)
			).jsonValue();
			expect(proof).toEqual({
				keys: [`${origin}/${pack.fileName}`],
				resolved: `${origin}/${pack.fileName}`,
				answered: 1,
				first: 1,
				other: 2,
			});
		} finally {
			await browser.close();
		}
	}, 60_000);
});

// Three pages, each with a route chunk and a render-data chunk of its own, all loading a shared header and
// the runtime; `pair` names pages that also load one more chunk together. The route table and its preload list name
// every page's chunks.
function siteBundle(
	variant: {
		readonly aData?: string;
		readonly header?: string;
		readonly pair?: readonly string[];
		readonly pairValue?: string;
	} = {},
) {
	const part = (name: string, id: string, moduleIds: string[], code: string): TestChunk => ({
		...chunk(`build/chunk-${id}.js`, `!~{${id.slice(0, 3)}}~`, name, code),
		moduleIds,
	});
	const pages = ['a', 'b', 'c'];
	const id = (page: string, kind: string) =>
		`0${20 + pages.indexOf(page) * 2 + (kind === 'ROUT' ? 1 : 0)}${page.toUpperCase()}${kind}`;
	const items = [
		part(
			'runtime',
			'010RUNTI',
			['/app/node_modules/@markless/web/dist/runtime.js'],
			'export const run=()=>0;',
		),
		part(
			'header',
			'011HEADE',
			['/app/components/header.tsrx'],
			`import{run}from"./chunk-010RUNTI.js";export const header=()=>${variant.header ?? '"h"'};`,
		),
		...(variant.pair
			? [part('pair', '019PAIRS', ['/app/components/pair.tsrx'], `export const pair=${variant.pairValue ?? '1'};`)]
			: []),
		...pages.flatMap((page) => [
			part(
				`${page}-data`,
				id(page, 'DATA'),
				[
					`\0virtual:markless:render-data:pages%2F${page}.tsrx`,
					...(page === 'a' ? ['/app/pages/a.tsrx?markless-render-data'] : []),
				],
				`export const data=${page === 'a' ? (variant.aData ?? '1') : `"${page}"`};`,
			),
			part(
				`${page}-route`,
				id(page, 'ROUT'),
				[`/app/pages/${page}.tsrx?markless-route`],
				`import{data}from"./chunk-${id(page, 'DATA')}.js";import{header}from"./chunk-011HEADE.js";import{run}from"./chunk-010RUNTI.js";${variant.pair?.includes(page) ? 'import{pair}from"./chunk-019PAIRS.js";export{pair};' : ''}export{data,header,run};`,
			),
		]),
		part(
			'table',
			'016TABLE',
			['/app/node_modules/@markless/router/src/vite/entries/resume-entry.ts'],
			`import{run}from"./chunk-010RUNTI.js";const pages={${pages.map((page) => `"/pages/${page}.tsrx":()=>import("./chunk-${id(page, 'ROUT')}.js")`).join(',')}};const preloads=[${pages.map((page) => `"/docs/build/chunk-${id(page, 'DATA')}.js"`).join(',')}];export{pages,preloads,run};`,
		),
	];
	return Object.fromEntries(items.map((item) => [item.fileName, item]));
}

const isRoute = (moduleId: string) => /^pages\/[^?]+\.tsrx$/.test(moduleId);

async function buildSite(bundle: Record<string, TestChunk>) {
	const specifiers = await specifyChunkReferences(bundle, { publicPath, root: '/app', isRoute });
	await renameChunksToContentHashes(bundle);
	return specifiers.importMap();
}

const mappedNames = (bundle: Record<string, TestChunk>, map: { imports: Record<string, string> }) =>
	Object.values(map.imports)
		.map((url) => Object.values(bundle).find((item) => publicPath(item.fileName) === url)!.name)
		.sort();
const file = (bundle: Record<string, TestChunk>, name: string) =>
	byName(bundle, name).fileName.slice('build/'.length);

describe('with route modules, only chunks several pages load go through the import map', () => {
	test("a page's own chunks are named by path; shared chunks keep their specifiers", async () => {
		const bundle = siteBundle();
		const map = await buildSite(bundle);

		expect(mappedNames(bundle, map)).toEqual(['header', 'runtime']);
		const aRoute = byName(bundle, 'a-route').code;
		expect(aRoute).toContain(`from"./${file(bundle, 'a-data')}"`);
		expect(aRoute).not.toContain(file(bundle, 'header'));
		const table = byName(bundle, 'table').code;
		expect(table).toContain(`import("./${file(bundle, 'a-route')}")`);
		expect(table).toContain(`"/docs/build/${file(bundle, 'b-data')}"`);
		const mapped = {
			...bundle,
			[MARKLESS_IMPORT_MAP_ASSET]: {
				type: 'asset',
				fileName: MARKLESS_IMPORT_MAP_ASSET,
				source: JSON.stringify(map),
			},
		};
		expect(unmappedChunkSpecifiers(mapped)).toEqual([]);
		expect(await staleContentHashNames(bundle)).toEqual([]);
	});

	test("editing one page renames that page's chunks and the table, never the other page or a shared chunk", async () => {
		const before = siteBundle();
		const after = siteBundle({ aData: '9' });
		await buildSite(before);
		await buildSite(after);
		const renamed = (name: string) => file(after, name) !== file(before, name);

		expect(['a-data', 'a-route', 'table'].filter(renamed)).toEqual([
			'a-data',
			'a-route',
			'table',
		]);
		expect(['b-data', 'b-route', 'header', 'runtime'].filter(renamed)).toEqual([]);
	});

	test("a page's pack cut into size-capped parts stays that page's: no part goes through the map", async () => {
		const bundle = siteBundle();
		// The second part of page a's navigation pack, which the first part imports.
		const part = {
			...chunk('build/chunk-017APART.js', '!~{017}~', 'a-data-part2', 'export const more=3;'),
			moduleIds: ['/app/pages/a-table.ts'],
		};
		bundle[part.fileName] = part;
		const aData = byName(bundle, 'a-data');
		aData.code = `import{more}from"./chunk-017APART.js";${aData.code.replace('export const data=1;', 'export const data=more;')}`;
		const packOf = (id: string) =>
			id.includes('a-table')
				? 'navigation:pages/a.tsrx-part2'
				: /pages(?:%2F|\/)a\.tsrx\?markless-route/.test(id)
					? 'route:pages/a.tsrx'
					: /pages(?:%2F|\/)a\.tsrx/.test(id)
						? 'navigation:pages/a.tsrx'
						: id.includes('header')
							? 'shared'
							: undefined;
		const specifiers = await specifyChunkReferences(bundle, {
			publicPath,
			root: '/app',
			isRoute,
			packs: { packOf, packRoutes: () => undefined },
		});
		await renameChunksToContentHashes(bundle);

		expect(mappedNames(bundle, specifiers.importMap())).toEqual(['header', 'runtime']);
		expect(byName(bundle, 'a-data').code).toContain(`from"./${file(bundle, 'a-data-part2')}"`);
	});

	test('a chunk two pages load is named by path; one three pages load goes through the map', async () => {
		const bundle = siteBundle({ pair: ['a', 'b'] });
		const map = await buildSite(bundle);

		expect(mappedNames(bundle, map)).toEqual(['header', 'runtime']);
		for (const page of ['a', 'b'])
			expect(byName(bundle, `${page}-route`).code).toContain(`from"./${file(bundle, 'pair')}"`);
	});

	test("a page's own runtime is named by path however many pages load it, so no other page's map lists it", async () => {
		const pageOwn = (id: string) => id.includes('pair');
		const packs = { packOf: () => undefined, packRoutes: () => undefined, pageOwn };
		const bundle = siteBundle({ pair: ['a', 'b', 'c'] });
		const specifiers = await specifyChunkReferences(bundle, { publicPath, root: '/app', isRoute, packs });
		await renameChunksToContentHashes(bundle);

		expect(mappedNames(bundle, specifiers.importMap())).toEqual(['header', 'runtime']);
		for (const page of ['a', 'b', 'c'])
			expect(byName(bundle, `${page}-route`).code).toContain(`from"./${file(bundle, 'pair')}"`);
	});

	test('editing a chunk two pages load renames those pages\' chunks, never the third page or a shared chunk', async () => {
		const before = siteBundle({ pair: ['a', 'b'] });
		const after = siteBundle({ pair: ['a', 'b'], pairValue: '7' });
		await buildSite(before);
		await buildSite(after);
		const renamed = (name: string) => file(after, name) !== file(before, name);

		expect(['pair', 'a-route', 'b-route', 'c-route', 'header', 'runtime'].filter(renamed)).toEqual([
			'pair',
			'a-route',
			'b-route',
		]);
	});

	test('editing a shared chunk renames only that chunk; the pages that load it keep their bytes', async () => {
		const before = siteBundle();
		const after = siteBundle({ header: '"changed"' });
		const beforeMap = await buildSite(before);
		const afterMap = await buildSite(after);

		expect(file(after, 'header')).not.toBe(file(before, 'header'));
		for (const name of ['a-route', 'b-route', 'table', 'a-data', 'runtime'])
			expect(byName(after, name).code).toBe(byName(before, name).code);
		expect(Object.keys(afterMap.imports)).toEqual(Object.keys(beforeMap.imports));
	});
});
