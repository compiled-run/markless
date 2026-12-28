import { expect, test } from 'vitest';
import { nativePackingPlugins } from '../src/build/native-packing.ts';
import { plannedStylesheetRoutes, stylesheetsOutsideRoutes } from '../src/build/planned-landing.ts';
import { MARKLESS_INTERACTION_CLOSURES_ASSET } from '../src/build/planned-landing.ts';
import { planRoutePackGroups } from '../src/build/route-pack-groups.ts';

const isStylesheet = (id: string) => id.endsWith('.css');

// A route set's component can ride a pack every route loads; its sheet belongs to the routes that reach its styles.
test('each stylesheet is attributed to the routes that reach one of its style modules', async () => {
	const route = (name: string) => `/app/pages/${name}.tsui?markless-route`;
	const graph: Record<string, { imports: string[]; dynamic?: string[]; entry?: true }> = {
		'/app/entry.ts': {
			imports: ['/app/global.css'],
			dynamic: [route('home'), route('dial'), route('meter')],
			entry: true,
		},
		'/app/global.css': { imports: [] },
		[route('home')]: { imports: ['/app/src/nav.tsui'] },
		[route('dial')]: { imports: ['/app/src/nav.tsui', '/app/src/study.tsui'] },
		// The meter reaches the study only through a lazy import.
		[route('meter')]: { imports: ['/app/src/nav.tsui'], dynamic: ['/app/src/study.tsui'] },
		'/app/src/nav.tsui': { imports: ['/app/src/nav.tsui.css'] },
		'/app/src/nav.tsui.css': { imports: [] },
		'/app/src/study.tsui': { imports: ['/app/src/study.tsui.css'] },
		'/app/src/study.tsui.css': { imports: [] },
	};
	const [packing] = nativePackingPlugins(
		() => '/app',
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		isStylesheet,
	);
	type Hook = (this: unknown, ...args: unknown[]) => unknown;
	const info = (id: string) => ({
		importedIds: graph[id]!.imports,
		dynamicallyImportedIds: graph[id]!.dynamic ?? [],
		isEntry: graph[id]!.entry === true,
		exports: [],
		code: 'x',
	});
	await (packing!.buildEnd as Hook).call({
		getModuleIds: () => Object.keys(graph)[Symbol.iterator](),
		getModuleInfo: info,
		resolve: async () => null,
	});
	(packing!.renderStart as Hook).call({});
	const renderChunk = (packing!.renderChunk as { handler: Hook }).handler;
	const chunks = [
		// One pack every route loads holds the nav, the study and both their styles; Vite splits its CSS into two sheets here.
		{ moduleIds: ['/app/src/nav.tsui', '/app/src/nav.tsui.css'], css: ['assets/nav.css'] },
		{
			moduleIds: ['/app/src/study.tsui', '/app/src/study.tsui.css'],
			css: ['assets/study.css'],
		},
		{ moduleIds: ['/app/entry.ts', '/app/global.css'], css: ['assets/global.css'] },
		{ moduleIds: ['/app/src/no-css.ts'], css: [] },
	];
	for (const chunk of chunks)
		renderChunk.call({}, '', {
			moduleIds: chunk.moduleIds,
			viteMetadata: { importedCss: new Set(chunk.css) },
		});
	let asset = '';
	await (packing!.generateBundle as Hook).call(
		{ emitFile: (file: { source: string }) => (asset = file.source), getModuleInfo: info },
		{},
		{},
	);
	const written = { [MARKLESS_INTERACTION_CLOSURES_ASSET]: { type: 'asset', source: asset } };
	const routes = plannedStylesheetRoutes(written);
	expect(Object.fromEntries([...routes].map(([sheet, names]) => [sheet, [...names]]))).toEqual({
		'assets/nav.css': ['pages/dial.tsui', 'pages/home.tsui', 'pages/meter.tsui'],
		'assets/study.css': ['pages/dial.tsui', 'pages/meter.tsui'],
	});
	// The entry's sheet is outside every route closure: unattributed, so every route that reaches it keeps it.
	expect(routes.has('assets/global.css')).toBe(false);
	expect(stylesheetsOutsideRoutes(written)).toEqual(['assets/global.css']);
});

test('a route that imports another route’s module reaches what that route reaches', async () => {
	const moduleRoutes = new Map<string, ReadonlySet<string>>();
	await planRoutePackGroups({
		modules: new Map([
			['home', { dependencies: ['gallery'], source: 'home' }],
			['gallery', { dependencies: ['frame'], source: 'gallery' }],
			['frame', { dependencies: ['frame.css'], source: 'frame' }],
			['frame.css', { dependencies: [], source: 'frame.css' }],
			['about', { dependencies: [], source: 'about' }],
		]),
		routes: new Map([
			['/home', ['home']],
			['/gallery', ['gallery']],
			['/about', ['about']],
		]),
		moduleRoutes,
	});
	expect([...moduleRoutes.get('frame.css')!].sort()).toEqual(['/gallery', '/home']);
	expect([...moduleRoutes.get('about')!]).toEqual(['/about']);
});
