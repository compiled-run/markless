import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import type { Plugin } from 'vite';
import { expect, test } from 'vitest';
import { clientAssetsManifestPath } from '../../src/vite/client-assets-manifest.ts';
import { router } from '../../src/vite/index.ts';

const flattenPlugins = (plugins: unknown[]): Plugin[] =>
	plugins.flatMap((plugin) =>
		Array.isArray(plugin) ? flattenPlugins(plugin) : [plugin],
	) as Plugin[];

const hookHandler = (hook: unknown) => {
	if (typeof hook === 'function') return hook;
	if (
		typeof hook === 'object' &&
		hook !== null &&
		'handler' in hook &&
		typeof hook.handler === 'function'
	) {
		return hook.handler;
	}
	return undefined;
};

function chunk(overrides: {
	readonly code?: string;
	readonly dynamicImports?: readonly string[];
	readonly fileName: string;
	readonly imports?: readonly string[];
	readonly moduleIds?: readonly string[];
	readonly viteMetadata?: {
		readonly importedCss?: ReadonlySet<string> | readonly string[];
	};
}) {
	return {
		code: overrides.code,
		type: 'chunk',
		dynamicImports: [...(overrides.dynamicImports ?? [])],
		facadeModuleId: null,
		fileName: overrides.fileName,
		imports: [...(overrides.imports ?? [])],
		moduleIds: [...(overrides.moduleIds ?? [])],
		viteMetadata: overrides.viteMetadata,
	};
}

// A route's CSS rides chunks the static import graph cannot reach: component
// chunks pulled in by a dynamic edge, and symbol-module chunks the symbol
// resolver demands through a computed import table (no bundle import edge at
// all). Harvesting only the route chunk's static closure shipped those pages
// with no stylesheet link. The closure is route-scoped, so a sibling route
// must not pick up the other route's sheets.
test('collects stylesheets from a route’s dynamic and symbol chunks, and only its own', async () => {
	const workspace = await mkdtemp(join(tmpdir(), 'markless-router-route-styles-'));
	const root = join(workspace, 'app');
	const clientOutDir = join(root, 'dist/client');
	const manifestPath = clientAssetsManifestPath(clientOutDir);
	const resolvedConfig = {
		base: '/app/',
		command: 'build',
		environments: {
			browser: { consumer: 'client', build: { outDir: 'dist/client' } },
			ssr: { consumer: 'server', build: { outDir: join(root, 'dist/server') } },
		},
		root,
	};
	const symbolModuleId = (sourceFile: string, symbolId: string) =>
		`\0virtual:markless:symbol:${encodeURIComponent(sourceFile)}:${encodeURIComponent(symbolId)}`;
	const bundle = {
		'build/navigation.js': chunk({
			code: `const routePreloadsJson = "__MARKLESS_ROUTER_ROUTE_PRELOADS__"; const routes = {"pages/gallery.tsui":()=>import("./gallery.js"),"pages/journal.tsui":()=>import("./journal.js")};`,
			dynamicImports: ['build/gallery.js', 'build/journal.js'],
			fileName: 'build/navigation.js',
			moduleIds: ['/repo/packages/router/src/vite/entries/client-entry.ts'],
			viteMetadata: { importedCss: ['assets/global.css'] },
		}),
		'build/resume.js': chunk({
			code: `const routes = {"/pages/gallery.tsui":()=>import("./gallery.js"),"/pages/journal.tsui":()=>import("./journal.js")};`,
			dynamicImports: ['build/gallery.js', 'build/journal.js'],
			fileName: 'build/resume.js',
			moduleIds: ['/repo/packages/router/src/vite/entries/resume-entry.ts'],
		}),
		'build/gallery.js': chunk({
			dynamicImports: ['build/gallery-demo.js'],
			fileName: 'build/gallery.js',
			moduleIds: [join(root, 'pages/gallery.tsui')],
			viteMetadata: { importedCss: ['assets/gallery-page.css'] },
		}),
		// Demanded by the gallery route chunk through a dynamic edge only.
		'build/gallery-demo.js': chunk({
			fileName: 'build/gallery-demo.js',
			viteMetadata: { importedCss: ['assets/gallery-demo.css'] },
		}),
		'build/gallery-tap-symbol.js': chunk({
			fileName: 'build/gallery-tap-symbol.js',
			imports: ['build/ui-family.js'],
			moduleIds: [symbolModuleId(join(root, 'pages/gallery.tsui'), 'symbol:0')],
		}),
		// Family CSS reachable only through the symbol chunk's static import.
		'build/ui-family.js': chunk({
			fileName: 'build/ui-family.js',
			viteMetadata: { importedCss: ['assets/ui-family.css'] },
		}),
		'build/journal.js': chunk({
			fileName: 'build/journal.js',
			moduleIds: [join(root, 'pages/journal.tsui')],
			viteMetadata: { importedCss: ['assets/journal-page.css'] },
		}),
		'build/journal-save-symbol.js': chunk({
			fileName: 'build/journal-save-symbol.js',
			moduleIds: [symbolModuleId(join(root, 'pages/journal.tsui'), 'symbol:0')],
			viteMetadata: { importedCss: ['assets/journal-symbol.css'] },
		}),
	};

	try {
		const plugins = flattenPlugins([router()]);
		const configPlugin = plugins.find((plugin) => plugin.name === 'markless-router:vite');
		const clientContext = { environment: { config: resolvedConfig.environments.browser } };

		configPlugin?.configResolved?.(resolvedConfig as never);
		await hookHandler(configPlugin?.buildStart)?.call(clientContext);
		await hookHandler(configPlugin?.generateBundle)?.call(clientContext, {}, bundle);

		for (const fileName of [
			...Object.keys(bundle),
			'assets/global.css',
			'assets/gallery-page.css',
			'assets/gallery-demo.css',
			'assets/ui-family.css',
			'assets/journal-page.css',
			'assets/journal-symbol.css',
		]) {
			const path = join(clientOutDir, fileName);
			await mkdir(join(path, '..'), { recursive: true });
			await writeFile(path, fileName.endsWith('.css') ? '/* scoped */' : 'export {};');
		}
		await hookHandler(configPlugin?.writeBundle)?.call(clientContext, {}, bundle);

		const persisted = JSON.parse(await readFile(manifestPath, 'utf8')) as {
			readonly routes: { readonly styles: Record<string, readonly string[]> };
		};

		// Entry/global sheet first, then discovery order — link order must not
		// shuffle between builds.
		expect(persisted.routes.styles['pages/gallery.tsui']).toEqual([
			'/app/assets/global.css',
			'/app/assets/gallery-page.css',
			'/app/assets/gallery-demo.css',
			'/app/assets/ui-family.css',
		]);
		expect(persisted.routes.styles['pages/journal.tsui']).toEqual([
			'/app/assets/global.css',
			'/app/assets/journal-page.css',
			'/app/assets/journal-symbol.css',
		]);
	} finally {
		await rm(workspace, { force: true, recursive: true });
	}
});

// The pack planner can put one route set's component into a pack every route loads, so the pack's sheet is reached
// from every route. A page links a sheet only when the planner attributes one of its style modules to that page; a
// sheet it cannot attribute stays on every route that reaches it.
test('a shared pack’s sheet is linked only on the routes that render its styles', async () => {
	const workspace = await mkdtemp(join(tmpdir(), 'markless-router-rendered-styles-'));
	const root = join(workspace, 'app');
	const clientOutDir = join(root, 'dist/client');
	const resolvedConfig = {
		base: '/',
		command: 'build',
		environments: {
			browser: { consumer: 'client', build: { outDir: 'dist/client' } },
			ssr: { consumer: 'server', build: { outDir: join(root, 'dist/server') } },
		},
		root,
	};
	const bundle = {
		'build/navigation.js': chunk({
			code: `const routePreloadsJson = "__MARKLESS_ROUTER_ROUTE_PRELOADS__"; const routes = {"pages/home.tsui":()=>import("./home.js"),"pages/dial.tsui":()=>import("./dial.js")};`,
			dynamicImports: ['build/home.js', 'build/dial.js'],
			fileName: 'build/navigation.js',
			moduleIds: ['/repo/packages/router/src/vite/entries/client-entry.ts'],
		}),
		'build/resume.js': chunk({
			fileName: 'build/resume.js',
			moduleIds: ['/repo/packages/router/src/vite/entries/resume-entry.ts'],
		}),
		'build/home.js': chunk({
			fileName: 'build/home.js',
			imports: ['build/wide-pack.js'],
			moduleIds: [join(root, 'pages/home.tsui')],
		}),
		'build/dial.js': chunk({
			fileName: 'build/dial.js',
			imports: ['build/wide-pack.js'],
			moduleIds: [join(root, 'pages/dial.tsui')],
		}),
		'build/wide-pack.js': chunk({
			fileName: 'build/wide-pack.js',
			viteMetadata: { importedCss: ['assets/nav.css', 'assets/study.css', 'assets/vendor.css'] },
		}),
		'build/interaction-closures.json': {
			type: 'asset',
			fileName: 'build/interaction-closures.json',
			source: JSON.stringify({
				routes: [],
				stylesheetRoutes: {
					'assets/nav.css': ['pages/dial.tsui', 'pages/home.tsui'],
					'assets/study.css': ['pages/dial.tsui'],
					// Code pages load late and share sits in a chunk no route's preloads name.
					'assets/late.css': ['pages/dial.tsui'],
				},
				stylesheetsOutsideRoutes: ['assets/script.css', 'assets/vendor.css'],
			}),
		},
	};

	try {
		const plugins = flattenPlugins([router()]);
		const configPlugin = plugins.find((plugin) => plugin.name === 'markless-router:vite');
		const clientContext = { environment: { config: resolvedConfig.environments.browser } };
		configPlugin?.configResolved?.(resolvedConfig as never);
		await hookHandler(configPlugin?.buildStart)?.call(clientContext);
		await hookHandler(configPlugin?.generateBundle)?.call(clientContext, {}, bundle);
		for (const fileName of [
			...Object.keys(bundle),
			'assets/nav.css',
			'assets/study.css',
			'assets/vendor.css',
			'assets/late.css',
			'assets/script.css',
		]) {
			const path = join(clientOutDir, fileName);
			await mkdir(join(path, '..'), { recursive: true });
			await writeFile(path, fileName.endsWith('.js') ? 'export {};' : '/* sheet */');
		}
		await hookHandler(configPlugin?.writeBundle)?.call(clientContext, {}, bundle);
		const persisted = JSON.parse(
			await readFile(clientAssetsManifestPath(clientOutDir), 'utf8'),
		) as { readonly routes: { readonly styles: Record<string, readonly string[]> } };

		expect(persisted.routes.styles['pages/dial.tsui']).toEqual([
			'/assets/nav.css',
			'/assets/study.css',
			'/assets/vendor.css',
			'/assets/late.css',
			'/assets/script.css',
		]);
		expect(persisted.routes.styles['pages/home.tsui']).toEqual([
			'/assets/nav.css',
			'/assets/vendor.css',
			'/assets/script.css',
		]);
	} finally {
		await rm(workspace, { force: true, recursive: true });
	}
});

// The document module lives only in the server build, so its scoped CSS (its
// own block and its rendered components') never reaches the client manifest.
// The server build patches that closure into the route-preloads module, and
// the server entry links it on every route ahead of the route's own sheets.
test('the server build patches the document chunk’s stylesheet closure, dependencies first, and nothing route-owned', async () => {
	const root = '/repo/app';
	const resolvedConfig = {
		base: '/app/',
		command: 'build',
		environments: {
			browser: { consumer: 'client', build: { outDir: 'dist/client' } },
			ssr: { consumer: 'server', build: { outDir: join(root, 'dist/server') } },
		},
		root,
	};
	const bundle = {
		'index.mjs': chunk({
			code: `const documentStylesheetsJson = "__MARKLESS_ROUTER_DOCUMENT_STYLESHEETS__";`,
			fileName: 'index.mjs',
			imports: ['_ssr/document.mjs', '_ssr/gallery.mjs'],
		}),
		'_ssr/document.mjs': chunk({
			fileName: '_ssr/document.mjs',
			imports: ['_ssr/site-header.mjs'],
			moduleIds: [join(root, 'document.tsui')],
			viteMetadata: { importedCss: ['assets/document.css'] },
		}),
		'_ssr/site-header.mjs': chunk({
			fileName: '_ssr/site-header.mjs',
			moduleIds: [join(root, 'components/site-header.tsui')],
			viteMetadata: { importedCss: ['assets/site-header.css'] },
		}),
		'_ssr/gallery.mjs': chunk({
			fileName: '_ssr/gallery.mjs',
			moduleIds: [join(root, 'pages/gallery.tsui')],
			viteMetadata: { importedCss: ['assets/gallery-page.css'] },
		}),
	};

	const plugins = flattenPlugins([router()]);
	const configPlugin = plugins.find((plugin) => plugin.name === 'markless-router:vite');
	const serverContext = { environment: { config: resolvedConfig.environments.ssr } };

	configPlugin?.configResolved?.(resolvedConfig as never);
	await hookHandler(configPlugin?.generateBundle)?.call(serverContext, {}, bundle);

	expect(bundle['index.mjs'].code).toBe(
		`const documentStylesheetsJson = "[\\"/app/assets/site-header.css\\",\\"/app/assets/document.css\\"]";`,
	);
});

// A host that bundles the server build's output again (Nitro) runs the server generateBundle over the same code twice.
test('the document stylesheets and their text survive a second server bundle pass over the same code', async () => {
	const root = '/repo/app';
	const resolvedConfig = {
		base: '/app/',
		command: 'build',
		environments: {
			browser: { consumer: 'client', build: { outDir: 'dist/client' } },
			ssr: { consumer: 'server', build: { outDir: join(root, 'dist/server') } },
		},
		root,
	};
	const plugins = flattenPlugins([router()]);
	const configPlugin = plugins.find((plugin) => plugin.name === 'markless-router:vite');
	const routesPlugin = plugins.find((plugin) => plugin.name === 'markless-router:routes');
	const serverContext = { environment: { config: resolvedConfig.environments.ssr } };
	configPlugin?.configResolved?.(resolvedConfig as never);
	routesPlugin?.configResolved?.(resolvedConfig as never);
	const source = (await hookHandler(routesPlugin?.load)?.call(
		serverContext,
		'\0virtual:markless-router/route-preloads',
	)) as string;
	const bundle = {
		'index.mjs': chunk({ code: source, fileName: 'index.mjs', imports: ['_ssr/document.mjs'] }),
		'_ssr/document.mjs': chunk({
			fileName: '_ssr/document.mjs',
			moduleIds: [join(root, 'document.tsui')],
			viteMetadata: { importedCss: ['assets/document.css'] },
		}),
		'assets/document.css': {
			type: 'asset',
			fileName: 'assets/document.css',
			source: 'body{margin:0}',
		},
	};
	for (let pass = 0; pass < 2; pass++)
		await hookHandler(configPlugin?.generateBundle)?.call(serverContext, {}, bundle);
	const evaluated = runInNewContext(
		`${bundle['index.mjs'].code!.replace(/export (const|function) /g, '$1 ')};({documentStylesheets,stylesheetSources})`,
		{},
	);
	expect(evaluated.documentStylesheets).toEqual(['/app/assets/document.css']);
	expect(evaluated.stylesheetSources).toEqual({ '/app/assets/document.css': 'body{margin:0}' });
});
