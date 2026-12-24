import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { machinePathLeaks, withoutMachinePaths } from '../src/build/machine-paths.ts';
import { rootRelativeId } from '../src/module-id.ts';

const root = '/checkout/app';

test('rootRelativeId respells every id shape a build writes into output', () => {
	expect(rootRelativeId('/checkout/app/src/a.tsrx?markless-symbols', root)).toBe(
		'src/a.tsrx?markless-symbols',
	);
	expect(
		rootRelativeId(
			`virtual:markless:symbol:${encodeURIComponent('/checkout/app/src/a.tsrx')}:symbol%3A0`,
			root,
		),
	).toBe(`virtual:markless:symbol:${encodeURIComponent('src/a.tsrx')}:symbol%3A0`);
	expect(rootRelativeId('\0virtual:markless:resolver:/checkout/app/src/a.tsrx', root)).toBe(
		'\0virtual:markless:resolver:src/a.tsrx',
	);
	expect(
		rootRelativeId(`imported:${encodeURIComponent('/checkout/app/b.tsrx')}:symbol:1`, root),
	).toBe(`imported:${encodeURIComponent('b.tsrx')}:symbol:1`);
	expect(rootRelativeId('web/dev-log', root)).toBe('web/dev-log');
	expect(rootRelativeId('virtual:markless:dev-log', root)).toBe('virtual:markless:dev-log');
});

test('withoutMachinePaths drops a root spelled bare, as a query value or inside a chunk name', () => {
	const id = (at: string) =>
		`/node_modules/@markless/router/src/vite/entries/client-entry.ts?markless-router-root=${encodeURIComponent(at)}&lang.ts`;
	const chunkName = (at: string) =>
		`client-entry.ts_markless-router-root_${encodeURIComponent(at).replaceAll('%', '_')}_lang.ts_lang`;
	expect(withoutMachinePaths(id('/one/app'), '/one/app')).toBe(
		withoutMachinePaths(id('/two/app'), '/two/app'),
	);
	expect(withoutMachinePaths(chunkName('/one/app'), '/one/app')).toBe(
		withoutMachinePaths(chunkName('/two/app'), '/two/app'),
	);
});

test('machinePathLeaks names every emitted file that spells a checkout path, raw or encoded', () => {
	const leaks = machinePathLeaks(
		{
			'build/clean.js': { type: 'chunk', code: 'export const id = "src/a.tsrx";' },
			'build/raw.js': { type: 'chunk', code: 'x("/checkout/app/src/a.tsrx")' },
			'build/encoded.js': {
				type: 'chunk',
				code: `x("${encodeURIComponent('/checkout/app/src/a.tsrx')}")`,
			},
			'build/demand.json': { type: 'asset', source: '{"/checkout/app/src/a.tsrx":1}' },
			'build/bytes.bin': {
				type: 'asset',
				source: new TextEncoder().encode('/checkout/app/x'),
			},
		},
		[root],
		['/checkout/app/src/a.tsrx', '/checkout/app/x'],
	);
	expect(leaks).toEqual([
		'build/bytes.bin',
		'build/demand.json',
		'build/encoded.js',
		'build/raw.js',
	]);
});

test('machinePathLeaks catches a checkout path minted into an identifier', () => {
	const minted = `_virtual_markless_symbol_${encodeURIComponent('/checkout/app/src/a.tsrx').replace(/[^\w$]/g, '_')}_exports`;
	const leaks = machinePathLeaks(
		{
			'build/clean.js': {
				type: 'chunk',
				code: 'var _virtual_markless_symbol_src_2Fa_exports = {};',
			},
			'build/minted.js': { type: 'chunk', code: `var ${minted} = {};` },
			'build/raw-minted.js': {
				type: 'chunk',
				code: 'function init__checkout_app_src_a() {}',
			},
		},
		[root],
		[`virtual:markless:symbol:${encodeURIComponent('/checkout/app/src/a.tsrx')}:symbol%3A0`],
	);
	expect(leaks).toEqual(['build/minted.js', 'build/raw-minted.js']);
});

test('machinePathLeaks catches a bare root spelled as a query value, as a source map names it', () => {
	const source = `../entries/client-entry.ts?markless-router-root=${encodeURIComponent(root)}&lang.ts`;
	const leaks = machinePathLeaks(
		{
			'build/clean.js.map': { type: 'asset', source: '{"sources":["../src/a.ts"]}' },
			'build/scoped.js.map': { type: 'asset', source: JSON.stringify({ sources: [source] }) },
		},
		[root],
		[
			`/checkout/node_modules/@markless/router/src/vite/entries/client-entry.ts?markless-router-root=${encodeURIComponent(root)}&lang.ts`,
		],
	);
	expect(leaks).toEqual(['build/scoped.js.map']);
});

test('an app built at a short root such as /src ships clean output whose ids carry src segments', () => {
	const shortRoot = '/src';
	const leaks = machinePathLeaks(
		{
			'build/client.js': {
				type: 'chunk',
				code: [
					'import("node_modules/@markless/router/src/vite/client.ts?markless-symbols");',
					`x("${encodeURIComponent('node_modules/@markless/router/src/vite/client.ts')}");`,
					'var _virtual_markless_symbol_src_2Froutes_2Findex_exports = {};',
					'function init_node_modules__markless_router_src_vite_client() {}',
					'location.href = "/src/aboutness";',
				].join('\n'),
			},
			'build/client.js.map': {
				type: 'asset',
				source: '{"sources":["../node_modules/@markless/router/src/vite/client.ts"]}',
			},
		},
		[shortRoot],
		[
			'/src/src/routes/index.tsrx',
			'/src/routes/about.tsrx',
			'/src/node_modules/@markless/router/src/vite/client.ts',
		],
	);
	expect(leaks).toEqual([]);
});

test('an app built at a short root such as /src still reports a module id spelled by its absolute path', () => {
	const shortRoot = '/src';
	const leaks = machinePathLeaks(
		{
			'build/raw.js': { type: 'chunk', code: 'import("/src/routes/index.tsrx?markless-symbols")' },
			'build/url.js': { type: 'chunk', code: 'x("file:///src/routes/about.tsrx")' },
			'build/encoded.js': {
				type: 'chunk',
				code: `x("virtual:markless:symbol:${encodeURIComponent('/src/routes/index.tsrx')}:symbol%3A0")`,
			},
			'build/minted.js': { type: 'chunk', code: 'function init__src_routes_about() {}' },
			'build/scoped.js.map': {
				type: 'asset',
				source: `{"sources":["../entries/client-entry.ts?markless-router-root=${encodeURIComponent(shortRoot)}&lang.ts"]}`,
			},
		},
		[shortRoot],
		[
			'/src/routes/index.tsrx',
			'/src/routes/about.tsrx',
			`/src/node_modules/@markless/router/src/vite/entries/client-entry.ts?markless-router-root=${encodeURIComponent(shortRoot)}&lang.ts`,
		],
	);
	expect(leaks).toEqual([
		'build/encoded.js',
		'build/minted.js',
		'build/raw.js',
		'build/scoped.js.map',
		'build/url.js',
	]);
});

// The check as first written: every spelling of every module id searched through every file.
function leaksBySpelling(
	bundle: Record<string, { type: string; code?: string; source?: string }>,
	roots: readonly string[],
	moduleIds: readonly string[],
): string[] {
	const pathCharacter = /[\w$.@~+%-]/;
	const identifierCharacter = /[A-Za-z0-9$]/;
	const asIdentifier = (value: string) => value.replace(/[^\w$]/g, '_');
	const decoded = (value: string) => {
		try {
			return decodeURIComponent(value);
		} catch {
			return value;
		}
	};
	const pathIn = (id: string): string | null => {
		for (const root of roots) {
			const prefix = root === id ? root : `${root}/`;
			for (let at = id.indexOf(prefix); at !== -1; at = id.indexOf(prefix, at + 1)) {
				if (at > 0 && pathCharacter.test(id[at - 1]!)) continue;
				const end = id.indexOf(':', at);
				return end === -1 ? id.slice(at) : id.slice(at, end);
			}
		}
		return null;
	};
	const spellings: [string, RegExp][] = [];
	for (const id of moduleIds) {
		const queryAt = id.indexOf('?');
		const file = queryAt === -1 ? id : id.slice(0, queryAt);
		for (const candidate of new Set([file, decoded(file)])) {
			const found = pathIn(candidate);
			if (!found) continue;
			const slash = found.lastIndexOf('/');
			const dot = found.lastIndexOf('.');
			const path = dot > slash + 1 ? found.slice(0, dot) : found;
			const encoded = encodeURIComponent(path);
			spellings.push(
				[path, pathCharacter],
				[encoded, pathCharacter],
				[asIdentifier(path), identifierCharacter],
				[asIdentifier(encoded), identifierCharacter],
			);
		}
		if (queryAt !== -1)
			for (const value of id.slice(queryAt + 1).split('&')) {
				const raw = value.slice(value.indexOf('=') + 1);
				if (raw === value || pathIn(decoded(raw)) === null) continue;
				const encoded = encodeURIComponent(decoded(raw));
				spellings.push([encoded, pathCharacter], [asIdentifier(encoded), identifierCharacter]);
			}
	}
	const spells = (text: string) =>
		spellings.some(([spelling, inside]) => {
			for (let at = text.indexOf(spelling); at !== -1; at = text.indexOf(spelling, at + 1)) {
				const before = text[at - 1];
				const after = text[at + spelling.length];
				if (before !== undefined && inside.test(before)) continue;
				if (after !== undefined && after !== '.' && after !== '%' && inside.test(after))
					continue;
				return true;
			}
			return false;
		});
	return Object.entries(bundle)
		.filter(([, item]) => spells(item.code ?? item.source ?? ''))
		.map(([name]) => name)
		.sort();
}

test('machinePathLeaks reports exactly the files the per-spelling search reports, at every boundary', () => {
	const roots = ['/work/space/app', '/work/space', '/s'];
	const moduleIds = [
		'/work/space/app/src/a.tsrx',
		'/work/space/app/src/a-b.tsrx?markless-symbols',
		'/work/space/node_modules/@markless/router/src/client.ts?markless-router-root=%2Fwork%2Fspace%2Fapp&lang.ts',
		`virtual:markless:symbol:${encodeURIComponent('/work/space/app/src/c.tsrx')}:symbol%3A0`,
		'/s/routes/index.tsrx',
		'\0virtual:markless:resolver:/s/routes/x.ts',
		'src/relative.ts',
	];
	const spellingsOf = (path: string) => {
		const encoded = encodeURIComponent(path);
		return [path, encoded, encoded.replace(/[^\w$]/g, '_'), path.replace(/[^\w$]/g, '_')];
	};
	const paths = [
		'/work/space/app/src/a',
		'/work/space/app/src/a-b',
		'/work/space/node_modules/@markless/router/src/client',
		'/work/space/app/src/c',
		'/s/routes/index',
		'/s/routes/x',
		'/work/space/app',
		'/work/space/app/src',
		'/s/routes',
		'/s',
	];
	const edges = ['', ' ', '"', '.', '%', '/', '_', 'a', '$', '-', '9', '@', ':'];
	const bundle: Record<string, { type: string; code: string }> = {};
	let n = 0;
	for (const path of paths)
		for (const spelling of spellingsOf(path))
			for (const before of edges)
				for (const after of edges)
					bundle[`f${n++}.js`] = {
						type: 'chunk',
						code: `x("${before}${spelling}${after}") /s/other _s_ok %2Fs`,
					};
	const expected = leaksBySpelling(bundle, roots, moduleIds);
	expect(expected.length).toBeGreaterThan(0);
	expect(expected.length).toBeLessThan(n);
	expect(machinePathLeaks(bundle, roots, moduleIds)).toEqual(expected);
});

test('a build with thousands of modules is checked in one pass per root spelling, not one per module id', () => {
	const roots = ['/home/dev/site'];
	const moduleIds = Array.from({ length: 6000 }, (_, i) => `/home/dev/site/pages/p${i}/index.tsrx`);
	const clean = 'import{a as _p_x}from"./chunk-ab_cd.js";/* pages/p1/index */ '.repeat(1600);
	const bundle: Record<string, { type: string; code: string }> = {};
	for (let i = 0; i < 60; i++) bundle[`build/c${i}.js`] = { type: 'chunk', code: clean };
	bundle['build/leak.js'] = { type: 'chunk', code: `${clean}init__home_dev_site_pages_p5999_index()` };
	expect(machinePathLeaks(bundle, roots, moduleIds)).toEqual(['build/leak.js']);
});

test('a file linked in from outside the checkout is spelled by its package, not a climb out of the root', async () => {
	const base = await realpath(await mkdtemp(join(tmpdir(), 'markless-module-id-')));
	try {
		await mkdir(join(base, 'app'));
		await mkdir(join(base, 'linked/src'), { recursive: true });
		await writeFile(join(base, 'linked/package.json'), '{"name":"@acme/widgets"}');
		await writeFile(join(base, 'linked/src/dial.tsrx'), '');
		const id = rootRelativeId(join(base, 'linked/src/dial.tsrx'), join(base, 'app'));
		expect(id).toBe('node_modules/@acme/widgets/src/dial.tsrx');
	} finally {
		await rm(base, { recursive: true, force: true });
	}
});

test('a Windows drive colon is part of the path it starts', () => {
	const windowsRoot = 'C:/Users/me/app';
	const source = `${windowsRoot}/src/a.tsrx`;
	expect(rootRelativeId(`virtual:markless:resolver:${source}`, windowsRoot)).toBe(
		'virtual:markless:resolver:src/a.tsrx',
	);
	expect(rootRelativeId(`virtual:markless:symbol:${source}:symbol:0`, windowsRoot)).toBe(
		'virtual:markless:symbol:src/a.tsrx:symbol:0',
	);
	const leaks = machinePathLeaks(
		{
			'build/clean.js': { type: 'chunk', code: 'const C=1;' },
			'build/encoded.js': { type: 'chunk', code: `x("${encodeURIComponent(source)}")` },
			'build/raw.js': { type: 'chunk', code: `x("${source}")` },
		},
		[windowsRoot],
		[source, `virtual:markless:symbol:${encodeURIComponent(source)}:symbol%3A0`],
	);
	expect(leaks).toEqual(['build/encoded.js', 'build/raw.js']);
});
