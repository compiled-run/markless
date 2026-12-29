import { expect, test } from 'vitest';
import { rolldown } from 'rolldown';
import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
	isMarklessDeferredPack,
	isMarklessNavigationPack,
	isRevealPack,
	isStartupPack,
	lazyStartupPackName,
	packOfPiece,
	MARKLESS_DEFERRED_PACK,
	planRoutePackGroups,
	startupPackOfLazy,
} from '../src/build/route-pack-groups.ts';
import { computeInteractionClosures } from '../src/build/interaction-closures.ts';
import { symbolVirtualModuleId } from '../src/source-module.ts';

test('packs route-local modules together and retains shared module identity', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['alpha', { dependencies: ['control', 'shared'], source: 'a' }],
			['beta', { dependencies: ['shared'], source: 'b' }],
			['control', { dependencies: [], source: 'control' }],
			['hidden-handler', { dependencies: ['helper'], source: 'control' }],
			['helper', { dependencies: [], source: 'helper' }],
			['shared', { dependencies: [], source: 'shared' }],
			['router', { dependencies: ['alpha', 'beta'], source: 'router' }],
		]),
		routes: new Map([
			['/one', ['alpha']],
			['/two', ['beta']],
		]),
	});
	expect(groups.get('alpha')).toBe(groups.get('hidden-handler'));
	expect(groups.get('alpha')).toBe(groups.get('helper'));
	expect(groups.get('beta')).not.toBe(groups.get('alpha'));
	expect(groups.get('shared')).toBe('shared');
	expect(groups.has('router')).toBe(false);
	expect(new Set(groups.values()).size).toBe(3);
});

test('leaves modules outside every route closure to reachability chunking', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['entry', { dependencies: ['navigation'], source: 'entry' }],
			['navigation', { dependencies: ['polyfill', 'page'], source: 'navigation' }],
			['polyfill', { dependencies: ['polyfill-part'], source: 'polyfill' }],
			['polyfill-part', { dependencies: [], source: 'polyfill-part' }],
			['page', { dependencies: ['page-action'], source: 'page' }],
			['page-action', { dependencies: [], source: 'page-action' }],
		]),
		routes: new Map([['/page', ['page']]]),
	});
	expect(groups.get('page-action')).toBe(groups.get('page'));
	for (const id of ['entry', 'navigation', 'polyfill', 'polyfill-part'])
		expect(groups.has(id)).toBe(false);
});

// Code outside every route (the client render path) runs on any route; a module it imports
// placed in one route's pack would make every navigation fetch that route's pack.
test('keeps a module shared with code outside every route out of the route pack', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			[
				'entry',
				{
					dependencies: [],
					dynamicDependencies: ['renderer', 'list', 'form'],
					source: 'entry',
				},
			],
			['renderer', { dependencies: ['surface', 'common'], source: 'renderer' }],
			['surface', { dependencies: ['surface-part'], source: 'surface' }],
			['surface-part', { dependencies: [], source: 'surface-part' }],
			['list', { dependencies: ['row-mint', 'common'], source: 'list' }],
			['row-mint', { dependencies: ['surface', 'list-only'], source: 'row-mint' }],
			['list-only', { dependencies: [], source: 'list-only' }],
			['form', { dependencies: ['common'], source: 'form' }],
			['common', { dependencies: [], source: 'common' }],
			['about', { dependencies: [], source: 'about' }],
		]),
		routes: new Map([
			['/list', ['list']],
			['/form', ['form']],
			['/about', ['about']],
		]),
	});
	expect(groups.get('row-mint')).toBe(groups.get('list'));
	expect(groups.get('list-only')).toBe(groups.get('list'));
	expect(groups.has('surface')).toBe(false);
	expect(groups.has('surface-part')).toBe(false);
	expect(groups.get('common')).toBe('shared');
	for (const id of ['entry', 'renderer']) expect(groups.has(id)).toBe(false);
});

test('stops traversal at a foreign route root and handles circular dependencies', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['red', { dependencies: ['cycle', 'blue'] }],
			['blue', { dependencies: [] }],
			['cycle', { dependencies: ['red'] }],
		]),
		routes: new Map([
			['red-page', ['red']],
			['blue-page', ['blue']],
		]),
	});
	expect(groups.get('red')).toBe(groups.get('cycle'));
	expect(groups.get('red')).not.toBe(groups.get('blue'));
});

// A resume entry and a client render entry can share one source file. The render module and
// the constant data it imports belong to the entry that imports them, never to the resume's pack.
test('a source sibling another route imports stays out of the route that only shares its source', async () => {
	for (const [resume, render, data, handler, client] of [
		['resume', 'render', 'render-data', 'handler', 'client'],
		['wake', 'view', 'view-records', 'listener', 'boot'],
	]) {
		const groups = await planRoutePackGroups({
			modules: new Map([
				[
					resume!,
					{ dependencies: ['runtime'], dynamicDependencies: [handler!], source: 'page' },
				],
				[handler!, { dependencies: [], source: 'page' }],
				[render!, { dependencies: [data!, 'runtime'], source: 'page' }],
				[data!, { dependencies: [] }],
				[client!, { dependencies: [render!], source: 'client' }],
				['runtime', { dependencies: [], source: 'runtime' }],
			]),
			routes: new Map([
				['page', [resume!]],
				['client', [client!]],
			]),
		});
		expect(groups.get(render!)).toBe(groups.get(client!));
		expect(groups.get(data!)).toBe(groups.get(client!));
		expect(groups.get(resume!)).not.toBe(groups.get(render!));
		expect(groups.get(handler!)).toBe(groups.get(resume!));
	}
});

// A sibling nothing imports (a symbol the runtime loads by its module URL) still rides its source's route.
test('a source sibling no route imports rides the route of its source', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['page', { dependencies: ['widget'], source: 'page' }],
			['widget', { dependencies: [], source: 'widget' }],
			['widget-action', { dependencies: ['action-helper'], source: 'widget' }],
			['action-helper', { dependencies: [], source: 'action-helper' }],
		]),
		routes: new Map([['/page', ['page']]]),
	});
	expect(groups.get('widget-action')).toBe(groups.get('page'));
	expect(groups.get('action-helper')).toBe(groups.get('page'));
});

type TierModule = {
	dependencies: string[];
	dynamicDependencies?: string[];
	source?: string;
	size?: number;
};

// Two routes: each boots its page, one control each, a render path, and code nothing needs first.
function tierInput(order?: readonly string[], size = 20_000) {
	const at = (module: Omit<TierModule, 'size'>): TierModule => ({ ...module, size });
	const modules = new Map<string, TierModule>([
		[
			'a',
			at({
				dependencies: [],
				dynamicDependencies: ['a-open', 'a-draw', 'a-idle'],
				source: 'a',
			}),
		],
		['b', at({ dependencies: [], dynamicDependencies: ['b-open', 'b-draw'], source: 'b' })],
		['a-open', at({ dependencies: ['core', 'a-only'], source: 'a-open' })],
		['a-only', at({ dependencies: [], source: 'a-only' })],
		['b-open', at({ dependencies: ['core', 'a-chrome'], source: 'b-open' })],
		['core', at({ dependencies: [], source: 'core' })],
		['a-draw', at({ dependencies: ['chrome', 'a-chrome'], source: 'a-draw' })],
		['b-draw', at({ dependencies: ['chrome'], source: 'b-draw' })],
		['chrome', at({ dependencies: [], source: 'chrome' })],
		['a-chrome', at({ dependencies: [], source: 'a-chrome' })],
		['a-idle', at({ dependencies: ['idle-helper'], source: 'a-idle' })],
		['idle-helper', at({ dependencies: [], source: 'idle-helper' })],
	]);
	const closures = [
		{
			route: '/a',
			consumers: [
				{ key: 'boot', kind: 'boot' as const, modules: ['a'] },
				{
					key: 'render',
					kind: 'render' as const,
					modules: ['a-draw', 'chrome', 'a-chrome'],
				},
				{
					key: 'action:open',
					kind: 'action' as const,
					modules: ['a-open', 'core', 'a-only'],
				},
			],
		},
		{
			route: '/b',
			consumers: [
				{ key: 'boot', kind: 'boot' as const, modules: ['b'] },
				{ key: 'render', kind: 'render' as const, modules: ['b-draw', 'chrome'] },
				{
					key: 'action:open',
					kind: 'action' as const,
					modules: ['b-open', 'core', 'a-chrome'],
				},
			],
		},
	];
	return {
		modules: new Map((order ?? [...modules.keys()]).map((id) => [id, modules.get(id)!])),
		routes: new Map([
			['/a', ['a']],
			['/b', ['b']],
		]),
		closures,
		pagesLoadOneRoute: true,
	};
}

test('first-use code of an entry-rooted page rides its route pack, whole, in one preload round', async () => {
	const groups = await planRoutePackGroups({ ...tierInput(), pagesLoadOneRoute: false });
	for (const id of ['a', 'a-open', 'a-only']) expect(groups.get(id)).toBe('route:/a');
	expect(groups.get('b')).toBe('route:/b');
	expect(groups.get('core')).toBe('shared');
	expect(new Set(groups.values()).size).toBeLessThanOrEqual(8);
});

test('first-use code a routed page reaches only through import() rides a lazy route pack in the same round', async () => {
	const groups = await planLean(tierInput());
	expect(groups.get('a')).toBe('route:/a');
	for (const id of ['a-open', 'a-only'])
		expect(groups.get(id)).toBe(lazyStartupPackName('route:/a'));
	expect(isStartupPack(lazyStartupPackName('route:/a'))).toBe(true);
	expect(groups.get('b')).toBe('route:/b');
	expect(groups.get('core')).toBe('shared');
});

test('code only a client render needs leaves the landing packs for navigation packs', async () => {
	const groups = await planRoutePackGroups(tierInput());
	expect(isMarklessNavigationPack(groups.get('a-draw'))).toBe(true);
	expect(isMarklessNavigationPack(groups.get('b-draw'))).toBe(true);
	expect(groups.get('a-draw')).not.toBe(groups.get('b-draw'));
	// Both routes render it, so it shares one navigation pack.
	expect(groups.get('chrome')).toBe('navigation:shared');
	expect(isMarklessNavigationPack('route:/a')).toBe(false);
	expect(isMarklessNavigationPack(MARKLESS_DEFERRED_PACK)).toBe(false);
});

test('a navigation or deferred pack over the size cap splits into parts under it, one source per part', async () => {
	const input = tierInput(undefined, 300_000);
	const modules = new Map(input.modules);
	modules.set('a-draw', {
		...modules.get('a-draw')!,
		dependencies: ['chrome', 'a-chrome', 'a-draw-art'],
	});
	modules.set('a-draw-art', { dependencies: [], source: 'a-draw-art', size: 300_000 });
	const groups = await planRoutePackGroups({ ...input, modules, maxPackBytes: 500_000 });
	const parts = new Map<string, { size: number; sources: Set<string> }>();
	for (const [id, name] of groups) {
		if (isStartupPack(name)) continue;
		const part = parts.get(name) ?? { size: 0, sources: new Set<string>() };
		part.size += modules.get(id)!.size!;
		part.sources.add(modules.get(id)!.source!);
		parts.set(name, part);
	}
	expect(parts.size).toBeGreaterThan(2);
	for (const part of parts.values())
		expect(part.size <= 500_000 || part.sources.size === 1).toBe(true);
	expect(isMarklessDeferredPack(groups.get('idle-helper'))).toBe(true);
	expect(groups.get('idle-helper')).not.toBe(groups.get('a-idle'));
	expect(isMarklessNavigationPack(groups.get('a-draw'))).toBe(true);
	expect(isMarklessNavigationPack(groups.get('chrome'))).toBe(true);
	expect(groups.get('a')).toBe((await planRoutePackGroups(input)).get('a'));
});

// Names are shuffled against execution order, so only a cut that follows imports keeps pieces from importing each other both ways.
function shuffledChain(prefix: string, count: number, step: number) {
	const ids = Array.from(
		{ length: count },
		(_, index) => `${prefix}-${String((index * step) % count).padStart(2, '0')}`,
	);
	return { ids, dependenciesOf: (index: number) => (index + 1 < count ? [ids[index + 1]!] : []) };
}

function pieceGraphIsAcyclic(
	groups: ReadonlyMap<string, string>,
	modules: ReadonlyMap<string, { readonly dependencies: readonly string[] }>,
): boolean {
	const edges = new Map<string, Set<string>>();
	for (const [id, module] of modules)
		for (const dependency of module.dependencies) {
			const from = groups.get(id)!;
			const to = groups.get(dependency)!;
			if (from !== to) edges.set(from, (edges.get(from) ?? new Set()).add(to));
		}
	const state = new Map<string, 'open' | 'done'>();
	const acyclic = (node: string): boolean => {
		if (state.get(node) === 'done') return true;
		if (state.get(node) === 'open') return false;
		state.set(node, 'open');
		for (const next of edges.get(node) ?? []) if (!acyclic(next)) return false;
		state.set(node, 'done');
		return true;
	};
	return [...edges.keys()].every(acyclic);
}

// A routed page preloads every piece at once; pieces cut in execution order import only earlier pieces, so the bundler keeps each whole.
test.each([
	{ page: 'pages/docs', prefix: 'part', count: 24, step: 7, size: 60_000 },
	{ page: 'pages/shop', prefix: 'widget', count: 13, step: 5, size: 110_000 },
])(
	'a routed startup pack over the size cap cuts into a few pieces in execution order: $page',
	async ({ page, prefix, count, step, size }) => {
		const { ids, dependenciesOf } = shuffledChain(prefix, count, step);
		const modules = new Map<
			string,
			{ dependencies: string[]; source: string; size: number; firstEvent: boolean }
		>();
		ids.forEach((id, index) =>
			modules.set(id, {
				dependencies: dependenciesOf(index),
				source: id,
				size,
				firstEvent: true,
			}),
		);
		modules.set(page, { dependencies: [ids[0]!], source: page, size: 1_000, firstEvent: true });
		const input = { modules, routes: new Map([[page, [page]]]), pagesLoadOneRoute: true };
		const whole = await planRoutePackGroups(input);
		const groups = await planRoutePackGroups({ ...input, maxPackBytes: 500_000 });
		const pieces = new Map<string, number>();
		for (const [id, name] of groups) {
			expect(packOfPiece(name)).toBe(packOfPiece(whole.get(id)!));
			pieces.set(name, (pieces.get(name) ?? 0) + modules.get(id)!.size);
		}
		const total = [...modules.values()].reduce((sum, module) => sum + module.size, 0);
		expect(pieces.size).toBeGreaterThan(new Set(whole.values()).size);
		expect(pieces.size).toBeLessThanOrEqual(Math.ceil(total / 500_000) + 1);
		for (const bytes of pieces.values()) expect(bytes).toBeLessThanOrEqual(500_000);
		expect(pieceGraphIsAcyclic(groups, modules)).toBe(true);
	},
);

test('Rolldown keeps each execution-order piece of a startup pack whole and runs modules in source order', async () => {
	const { ids } = shuffledChain('piece', 9, 4);
	const sources = new Map<string, string>([
		['entry', `import "${ids[0]}"; globalThis.__pieceTrace.push("entry");`],
		...ids.map((id, index): [string, string] => [
			id,
			`${index + 1 < ids.length ? `import "${ids[index + 1]}";` : ''}globalThis.__pieceTrace.push("${id}");export const pad${index} = "${'x'.repeat(40_000)}";`,
		]),
	]);
	const modules = new Map(
		[...sources].map(([id, code]) => [
			id,
			{
				dependencies:
					id === 'entry'
						? [ids[0]!]
						: ids.slice(ids.indexOf(id) + 1, ids.indexOf(id) + 2),
				source: id,
				size: code.length,
				firstEvent: true,
			},
		]),
	);
	const groups = await planRoutePackGroups({
		modules,
		routes: new Map([['entry', ['entry']]]),
		pagesLoadOneRoute: true,
		maxPackBytes: 150_000,
	});
	const pieces = new Set(groups.values());
	expect(pieces.size).toBeGreaterThan(1);
	const build = await rolldown({
		input: 'entry',
		plugins: [
			{
				name: 'memory',
				resolveId: (id) => (sources.has(id) ? id : null),
				load: (id) => sources.get(id),
			},
		],
	});
	try {
		const output = await build.generate({
			format: 'es',
			strictExecutionOrder: true,
			codeSplitting: {
				groups: [
					{
						name: (id) => groups.get(id) ?? null,
						priority: 1000,
						includeDependenciesRecursively: false,
					},
				],
			},
		});
		const chunks = output.output.filter((item) => item.type === 'chunk');
		expect(chunks.length).toBeLessThanOrEqual(pieces.size + 1);
		const directory = await mkdtemp(join(tmpdir(), 'markless-startup-pieces-'));
		try {
			for (const chunk of chunks)
				await writeFile(join(directory, chunk.fileName), chunk.code);
			const entry = chunks.find((chunk) => chunk.isEntry)!;
			const trace = execFileSync(
				process.execPath,
				[
					'--input-type=module',
					'-e',
					`globalThis.__pieceTrace=[];await import(${JSON.stringify(pathToFileURL(join(directory, entry.fileName)).href)});console.log(JSON.stringify(__pieceTrace));`,
				],
				{ encoding: 'utf8' },
			);
			expect(JSON.parse(trace)).toEqual([...ids].reverse().concat('entry'));
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	} finally {
		await build.close();
	}
});

test('an entry-rooted startup pack stays whole over the size cap', async () => {
	const input = { ...tierInput(undefined, 300_000), pagesLoadOneRoute: false };
	const capped = await planRoutePackGroups({ ...input, maxPackBytes: 500_000 });
	const whole = await planRoutePackGroups(input);
	for (const [id, name] of whole) if (isStartupPack(name)) expect(capped.get(id)).toBe(name);
});

function revealInput(size: number) {
	const input = tierInput();
	const modules = new Map(input.modules);
	modules.set('a', { ...modules.get('a')!, dynamicDependencies: ['a-open', 'a-draw', 'a-arm'] });
	modules.set('a-arm', { dependencies: ['chrome'], source: 'a-arm', size });
	const [a, b] = input.closures;
	const closures = [
		{
			...a!,
			consumers: [
				...a!.consumers.map((consumer) =>
					consumer.kind === 'render'
						? { ...consumer, modules: [...consumer.modules, 'a-arm'] }
						: consumer,
				),
				{ key: 'reveal:open', kind: 'reveal' as const, modules: ['a-arm'] },
			],
		},
		b!,
	];
	return { ...input, modules, closures };
}

test("a closed arm's templates get a navigation pack of their own, apart from render data", async () => {
	const groups = await planRoutePackGroups(revealInput(20_000));
	const arm = groups.get('a-arm');
	expect(isMarklessNavigationPack(arm)).toBe(true);
	expect(arm).not.toBe(groups.get('a-draw'));
	expect(isStartupPack(groups.get('a-open')!)).toBe(true);
});

test("a closed arm's templates too small for a file of their own stay in the landing pack", async () => {
	const groups = await planRoutePackGroups(revealInput(200));
	expect(isStartupPack(groups.get('a-arm')!)).toBe(true);
});

test('what a part drawn later needs keeps a file of its own while some page can wait for it, although another lands with it', async () => {
	const input = revealInput(200);
	const [a, b] = input.closures;
	const modules = new Map(input.modules).set('b', { ...input.modules.get('b')!, dynamicDependencies: [...(input.modules.get('b')!.dynamicDependencies ?? []), 'a-arm'] });
	const needing = (route: typeof a) => ({ ...route!, consumers: [...route!.consumers, { key: 'action:open', kind: 'action' as const, modules: ['a-arm'] }] });
	const packs = async (closures: typeof input.closures) =>
		(await planRoutePackGroups({ ...input, modules, closures, partModules: new Set(['a-arm']) })).get('a-arm')!;
	for (const pack of [await packs([a!, b!]), await packs([a!, needing(b)])]) {
		expect(isRevealPack(pack)).toBe(true);
		expect(isMarklessNavigationPack(pack)).toBe(false);
	}
	expect(isRevealPack(await packs([needing(a), needing(b)]))).toBe(false);
});

// Gzip stand-in: the arm alone is 4000 B and adds `saving` bytes to the landing code it sits beside; `chrome`,
// render code the landing does not hold and the arm imports, is `imports` bytes.
const compressedBytes =
	(saving: number, imports = 0) =>
	async (ids: readonly string[]) =>
		ids.includes('a-arm')
			? ids.length === 1
				? 4000
				: 50_000 + saving
			: ids.length === 1 && ids[0] === 'chrome'
				? imports
				: 50_000;

test('a closed arm moves only when the bytes it takes off the landing outweigh what its file adds', async () => {
	const moving = await planRoutePackGroups({ ...revealInput(20_000), compressedBytes: compressedBytes(3000) });
	expect(isMarklessNavigationPack(moving.get('a-arm'))).toBe(true);
	const staying = await planRoutePackGroups({ ...revealInput(20_000), compressedBytes: compressedBytes(1000) });
	expect(isStartupPack(staying.get('a-arm')!)).toBe(true);
	// Its file brings the render code it imports, which the page then downloads too.
	const importing = await planRoutePackGroups({
		...revealInput(20_000),
		compressedBytes: compressedBytes(3000, 2000),
	});
	expect(isStartupPack(importing.get('a-arm')!)).toBe(true);
});

test('weighing a closed arm compresses the end of a large landing, not all of it', async () => {
	const input = revealInput(20_000);
	const modules = new Map(input.modules);
	const large = Array.from({ length: 20 }, (_, index) => `large-${index}`);
	for (const id of large) modules.set(id, { dependencies: [], source: id, size: 20_000 });
	modules.set('a', { ...modules.get('a')!, dependencies: large });
	const [a, ...others] = input.closures;
	const closures = [
		{ ...a!, consumers: [...a!.consumers, { key: 'boot', kind: 'boot' as const, modules: large }] },
		...others,
	];
	const weighed: string[][] = [];
	await planRoutePackGroups({
		...input,
		modules,
		closures,
		compressedBytes: async (ids) => {
			weighed.push([...ids]);
			return 0;
		},
	});
	const beside = weighed.filter((ids) => ids.length > 1 && ids.includes('a-arm'));
	// Two modules of 20,000 bytes fill gzip's window of 32 kB.
	expect(beside.map((ids) => ids.length)).toEqual([3]);
});

test("a closed arm's code another route's first use needs lands on both routes, as when arms rode their actions", async () => {
	const input = revealInput(20_000);
	const modules = new Map(input.modules);
	modules.set('b', { ...modules.get('b')!, dynamicDependencies: ['b-open', 'b-draw', 'a-arm'] });
	const [a, b] = input.closures;
	const closures = [
		a!,
		{
			...b!,
			consumers: b!.consumers.map((consumer) =>
				consumer.kind === 'action' ? { ...consumer, modules: [...consumer.modules, 'a-arm'] } : consumer,
			),
		},
	];
	const groups = await planRoutePackGroups({ ...input, modules, closures });
	expect(groups.get('a-arm')).toMatch(/^shared/);
});

test("a closed arm's templates that code outside the routes reaches stay in the landing pack", async () => {
	const input = revealInput(20_000);
	const modules = new Map(input.modules);
	modules.set('frame', { dependencies: ['chrome'], dynamicDependencies: ['a-arm'], size: 100 });
	const groups = await planRoutePackGroups({ ...input, modules });
	expect(isStartupPack(groups.get('a-arm')!)).toBe(true);
});

test('code no boot, first use or render needs is deferred', async () => {
	const groups = await planRoutePackGroups(tierInput());
	expect(groups.get('a-idle')).toBe(MARKLESS_DEFERRED_PACK);
	expect(groups.get('idle-helper')).toBe(MARKLESS_DEFERRED_PACK);
});

test('deferred code that imports render-only code rides its navigation pack, one fetch deep', async () => {
	const input = tierInput();
	const modules = new Map(input.modules);
	modules.set('a-idle', { ...modules.get('a-idle')!, dependencies: ['idle-helper'] });
	modules.set('idle-helper', { ...modules.get('idle-helper')!, dependencies: ['chrome'] });
	const groups = await planRoutePackGroups({ ...input, modules });
	expect(groups.get('idle-helper')).toBe(groups.get('chrome'));
	expect(groups.get('a-idle')).toBe(groups.get('chrome'));
});

test('deferred code splits by the routes that reach it and stays one fetch deep', async () => {
	const modules = new Map<string, TierModule>([
		[
			'a',
			{
				dependencies: [],
				dynamicDependencies: ['a-late', 'b-later'],
				source: 'a',
				size: 100,
			},
		],
		[
			'b',
			{
				dependencies: [],
				dynamicDependencies: ['b-late', 'b-later'],
				source: 'b',
				size: 100,
			},
		],
		['a-late', { dependencies: [], source: 'a-late', size: 40_000 }],
		['b-late', { dependencies: [], source: 'b-late', size: 40_000 }],
		['b-later', { dependencies: ['b-late'], source: 'b-later', size: 40_000 }],
	]);
	const groups = await planRoutePackGroups({
		modules,
		routes: new Map([
			['/a', ['a']],
			['/b', ['b']],
		]),
		closures: [
			{ route: '/a', consumers: [{ key: 'boot', kind: 'boot' as const, modules: ['a'] }] },
			{ route: '/b', consumers: [{ key: 'boot', kind: 'boot' as const, modules: ['b'] }] },
		],
	});
	for (const id of ['a-late', 'b-late', 'b-later'])
		expect(isMarklessDeferredPack(groups.get(id))).toBe(true);
	// Loading /a's own deferred code never pulls /b's; code both reach rides what it imports.
	expect(groups.get('a-late')).not.toBe(groups.get('b-late'));
	expect(groups.get('b-later')).toBe(groups.get('b-late'));
	expect(isMarklessDeferredPack('route:/a')).toBe(false);
});

test('a route pack never carries code another route needs to render', async () => {
	const groups = await planRoutePackGroups(tierInput());
	// First use on /b only, yet /a renders it: a /b route pack would pull /b's route chunk into /a.
	expect(groups.get('a-chrome')).toMatch(/^shared:/);
	expect(groups.get('a-chrome')).not.toBe(groups.get('b'));
	expect(groups.get('a-chrome')).not.toBe(groups.get('core'));
});

test('tiering skips a pack split that saves less than a file costs', async () => {
	const groups = await planRoutePackGroups(tierInput(undefined, 100));
	for (const id of ['a-idle', 'idle-helper', 'a-draw', 'chrome'])
		expect(isStartupPack(groups.get(id)!)).toBe(true);
	expect(groups.get('a-idle')).toBe('route:/a');
});

test("a tiny file the author imports with import() stays out of the landing, whatever else is deferred", async () => {
	const plan = (runtimeSize: number) =>
		planRoutePackGroups({
			modules: new Map([
				['page', { dependencies: ['tools', 'runtime'], source: 'page', app: true, size: 4_000 }],
				[
					'tools',
					{ dependencies: [], dynamicDependencies: ['panel', 'made'], source: 'tools', app: true, authored: true, size: 90 },
				],
				['panel', { dependencies: ['words', 'both'], source: 'panel', app: true, authored: true, size: 80 }],
				['words', { dependencies: [], source: 'words', app: true, authored: true, size: 40 }],
				['both', { dependencies: [], source: 'both', app: true, authored: true, size: 40 }],
				['made', { dependencies: ['both'], source: 'made', app: true, size: 40 }],
				['runtime', { dependencies: [], dynamicDependencies: ['capability'], source: 'runtime', size: 4_000 }],
				['capability', { dependencies: [], source: 'capability', size: runtimeSize }],
			]),
			routes: new Map([['/page', ['page']]]),
			closures: [
				{
					route: '/page',
					consumers: [{ key: 'boot', kind: 'boot' as const, modules: ['page', 'tools', 'runtime'] }],
				},
			],
		});
	for (const runtimeSize of [40, 40_000]) {
		const groups = await plan(runtimeSize);
		expect(isMarklessDeferredPack(groups.get('panel')), `panel beside ${runtimeSize}`).toBe(true);
		expect(groups.get('words')).toBe(groups.get('panel'));
	}
	// Everything else that small is not worth a file, and takes along what it imports itself.
	const small = await plan(40);
	for (const id of ['capability', 'made', 'both']) expect(isStartupPack(small.get(id)!), id).toBe(true);
});

test('first-use code some routes share joins the shared pack when its bytes cost less than a file', async () => {
	const size = (id: string) => (id === 'large' ? 40_000 : 100);
	const modules = new Map<string, TierModule>(
		['a', 'b', 'c', 'small', 'large'].map((id) => [
			id,
			{
				dependencies:
					(
						{ a: ['small', 'large'], b: ['large'], c: ['small'] } as Record<
							string,
							string[]
						>
					)[id] ?? [],
				source: id,
				size: size(id),
			},
		]),
	);
	const consumer = (route: string, extra: string[]) => ({
		route,
		consumers: [{ key: 'boot', kind: 'boot' as const, modules: [route.slice(1), ...extra] }],
	});
	const groups = await planRoutePackGroups({
		modules,
		routes: new Map([
			['/a', ['a']],
			['/b', ['b']],
			['/c', ['c']],
		]),
		pagesLoadOneRoute: true,
		closures: [
			consumer('/a', ['small', 'large']),
			consumer('/b', ['large']),
			consumer('/c', ['small']),
		],
	});
	expect(groups.get('small')).toBe('shared');
	expect(groups.get('large')).toMatch(/^shared:\w+$/);
});

test('small first-use code stays off the pages that do not need it when a file for exactly its routes exists', async () => {
	const plan = (largeSize: number, reachedByC: string[]) =>
		planRoutePackGroups({
			modules: new Map<string, TierModule>([
				['a', { dependencies: ['small', 'large'], source: 'a', size: 100 }],
				['b', { dependencies: ['small', 'large'], source: 'b', size: 100 }],
				['c', { dependencies: [], dynamicDependencies: reachedByC, source: 'c', size: 100 }],
				['small', { dependencies: [], source: 'small', size: 100 }],
				['large', { dependencies: [], source: 'large', size: largeSize }],
			]),
			routes: new Map([
				['/a', ['a']],
				['/b', ['b']],
				['/c', ['c']],
			]),
			pagesLoadOneRoute: true,
			closures: ['a', 'b', 'c'].map((id) => ({
				route: `/${id}`,
				consumers: [
					{
						key: 'boot',
						kind: 'boot' as const,
						modules: id === 'c' ? ['c'] : [id, 'small', 'large'],
					},
				],
			})),
		});
	// Whether the other page can reach the large code later changes nothing: the same two routes need it first.
	for (const groups of [await plan(40_000, ['large']), await plan(40_000, [])]) {
		expect(groups.get('large')).toMatch(/^shared:\w+$/);
		expect(groups.get('small')).toBe(groups.get('large'));
	}
	expect((await plan(100, ['large'])).get('small')).toBe('shared');
});

test('tier pack names do not depend on module discovery order', async () => {
	const forward = await planRoutePackGroups(tierInput());
	const reverse = await planRoutePackGroups(tierInput([...tierInput().modules.keys()].reverse()));
	expect(new Map([...reverse].sort())).toEqual(new Map([...forward].sort()));
});

test('a route without usable demand data preloads everything its landing reaches', async () => {
	const input = tierInput();
	const groups = await planRoutePackGroups({
		...input,
		closures: [
			{ route: '/a', fallback: 'missing-demand-map:a', consumers: [] },
			input.closures[1]!,
		],
	});
	for (const id of ['a', 'a-open', 'a-only', 'a-draw', 'a-idle', 'idle-helper'])
		expect(isStartupPack(groups.get(id)!)).toBe(true);
	expect(startupPackOfLazy(groups.get('a-idle')!)).toBe('route:/a');
	// The route with first-use data still tiers its own code.
	expect(isMarklessNavigationPack(groups.get('b-draw'))).toBe(true);
	expect(await planRoutePackGroups({ ...input, closures: [] })).toEqual(
		await planRoutePackGroups({
			...input,
			closures: input.closures.map(({ route }) => ({
				route,
				fallback: 'missing',
				consumers: [],
			})),
		}),
	);
});

test('undemanded runtime stays in the one deferred pack under tiering', async () => {
	const input = tierInput();
	const groups = await planRoutePackGroups({ ...input, undemandedDynamicTargets: new Set(['b-open']) });
	expect(groups.get('b-open')).toBe(MARKLESS_DEFERRED_PACK);
});

test("a route's navigation-only roots leave its landing pack for their own pack", async () => {
	const input = {
		modules: new Map([
			[
				'home-facade',
				{
					dependencies: [],
					dynamicDependencies: ['home-data', 'home-code'],
					source: 'home',
					navigationOnly: true,
				},
			],
			[
				'home-data',
				{ dependencies: ['home-handler', 'shared'], source: 'home', navigationOnly: true },
			],
			['home-code', { dependencies: ['home-handler', 'shared'], source: 'home' }],
			['home-handler', { dependencies: [], source: 'home' }],
			['static-facade', { dependencies: ['shared'], source: 'static', navigationOnly: true }],
			['shared', { dependencies: [] }],
		]),
		routes: new Map([
			['pages/home', ['home-facade', 'home-data', 'home-code', 'home-handler']],
			['pages/static', ['static-facade']],
		]),
	};
	const sized = new Map(
		[...input.modules].map(([id, module]) => [id, { ...module, size: 20_000 }]),
	);
	// Without first-use data every landing import is preloaded; navigation-only code still leaves.
	const groups = await planRoutePackGroups({ ...input, modules: sized });
	expect(groups.get('home-code')).toBe('route:pages/home');
	expect(groups.get('home-handler')).toBe('route:pages/home');
	expect(groups.get('home-facade')).toBe('navigation:pages/home');
	expect(groups.get('home-data')).toBe('navigation:pages/home');
	expect(isStartupPack(groups.get('home-code')!)).toBe(true);
	expect(isStartupPack(groups.get('home-data')!)).toBe(false);
	expect(isStartupPack(MARKLESS_DEFERRED_PACK)).toBe(false);
	// A route with nothing but navigation-only roots has no landing code to keep apart from.
	expect(groups.get('static-facade')).toBe('route:pages/static');
	expect(groups.get('shared')).toBe('shared');

	const tiered = await planRoutePackGroups({
		...input,
		modules: sized,
		closures: [
			{
				route: 'pages/home',
				consumers: [
					{ key: 'boot', kind: 'boot', modules: ['home-code', 'home-handler', 'shared'] },
					{
						key: 'render',
						kind: 'render',
						modules: ['home-facade', 'home-data', 'home-handler', 'shared'],
					},
				],
			},
			{
				route: 'pages/static',
				consumers: [
					{ key: 'render', kind: 'render', modules: ['static-facade', 'shared'] },
				],
			},
		],
	});
	// Known first use cuts the same navigation packs.
	expect(tiered.get('home-facade')).toBe(groups.get('home-facade'));
	expect(tiered.get('home-data')).toBe(groups.get('home-data'));
	expect(tiered.get('home-code')).toBe('route:pages/home');
	expect(isStartupPack(tiered.get('static-facade')!)).toBe(false);
});

test('render data a navigation-only root shares with landing code rides the landing pack once', async () => {
	const sized = (entries: [string, TierModule & { navigationOnly?: boolean }][]) =>
		new Map(entries.map(([id, module]) => [id, { ...module, size: 20_000 }]));
	const groups = await planRoutePackGroups({
		modules: sized([
			[
				'list-facade',
				{
					dependencies: [],
					dynamicDependencies: ['list-data'],
					source: 'list',
					navigationOnly: true,
				},
			],
			['list-data', { dependencies: ['list-render'], source: 'list', navigationOnly: true }],
			['list-resume', { dependencies: ['list-render'], source: 'list' }],
			['list-render', { dependencies: ['layout-render'] }],
			[
				'home-facade',
				{
					dependencies: [],
					dynamicDependencies: ['home-data'],
					source: 'home',
					navigationOnly: true,
				},
			],
			['home-data', { dependencies: ['home-render'], source: 'home', navigationOnly: true }],
			[
				'home-resume',
				{
					dependencies: [],
					dynamicDependencies: ['home-symbol', 'widget-data'],
					source: 'home',
				},
			],
			['home-symbol', { dependencies: [] }],
			// A component's own render data request is not a route root; landing code may load it.
			['widget-data', { dependencies: [], navigationOnly: true }],
			['home-render', { dependencies: ['layout-render', 'home-symbol'] }],
			['layout-render', { dependencies: [] }],
		]),
		routes: new Map([
			['pages/list', ['list-facade', 'list-data', 'list-resume']],
			['pages/home', ['home-facade', 'home-data', 'home-resume']],
		]),
		undemandedDynamicTargets: new Set(['home-symbol']),
	});
	expect(groups.get('list-render')).toBe('route:pages/list');
	expect(groups.get('list-data')).toBe('navigation:pages/list');
	expect(groups.get('home-render')).toBe('navigation:pages/home');
	expect(groups.get('home-data')).toBe('navigation:pages/home');
	expect(groups.get('home-resume')).toBe('route:pages/home');
	expect(groups.get('layout-render')).toBe('shared');
});

test('refuses missing route roots', async () => {
	await expect(
		planRoutePackGroups({ modules: new Map(), routes: new Map([['page', ['missing']]]) }),
	).rejects.toThrow(/missing/);
});

test('native ESM packing keeps unrelated module initialization lazy', async () => {
	const modules = new Map([
		[
			'entry',
			'export const first = () => import("first"); export const second = () => import("second");',
		],
		['first', 'globalThis.__nativePackTrace.push("first"); export const run = () => 17;'],
		['second', 'globalThis.__nativePackTrace.push("second"); export const run = () => 29;'],
	]);
	const build = await rolldown({
		input: 'entry',
		preserveEntrySignatures: 'allow-extension',
		plugins: [
			{
				name: 'memory',
				resolveId: (id) => (modules.has(id) ? id : null),
				load: (id) => modules.get(id),
			},
		],
	});
	try {
		const output = await build.generate({
			format: 'es',
			entryFileNames: '[name].mjs',
			strictExecutionOrder: true,
			codeSplitting: {
				groups: [{ name: 'transport', includeDependenciesRecursively: false }],
			},
		});
		const chunks = output.output.filter((item) => item.type === 'chunk');
		expect(chunks).toHaveLength(1);
		const directory = await mkdtemp(join(tmpdir(), 'markless-native-lazy-'));
		try {
			await writeFile(join(directory, chunks[0]!.fileName), chunks[0]!.code);
			const url = pathToFileURL(join(directory, chunks[0]!.fileName)).href;
			const proof = JSON.parse(
				execFileSync(
					process.execPath,
					[
						'--input-type=module',
						'-e',
						`globalThis.__nativePackTrace=[];const entry=await import(${JSON.stringify(url)});const initial=[...__nativePackTrace];const first=(await entry.first()).run();const middle=[...__nativePackTrace];const second=(await entry.second()).run();console.log(JSON.stringify({initial,first,middle,second,final:__nativePackTrace}));`,
					],
					{ encoding: 'utf8' },
				),
			);
			expect(proof).toEqual({
				initial: [],
				first: 17,
				middle: ['first'],
				second: 29,
				final: ['first', 'second'],
			});
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	} finally {
		await build.close();
	}
});

test('code reachable only through an undemanded dynamic import leaves the eager packs', async () => {
	for (const [page, capability, exclusive, common] of [
		['page', 'capability', 'capability-helper', 'runtime'],
		['screen', 'feature', 'feature-part', 'kernel'],
	] as const) {
		const groups = await planRoutePackGroups({
			modules: new Map([
				[page, { dependencies: [common], dynamicDependencies: ['wiring', capability] }],
				[`${page}-two`, { dependencies: [common], dynamicDependencies: [capability] }],
				[common, { dependencies: [] }],
				['wiring', { dependencies: [common] }],
				[capability, { dependencies: [exclusive, common], dynamicDependencies: ['late'] }],
				[exclusive, { dependencies: [] }],
				['late', { dependencies: [] }],
			]),
			routes: new Map([
				['/a', [page]],
				['/b', [`${page}-two`]],
			]),
			undemandedDynamicTargets: new Set([capability]),
		});
		for (const id of [capability, exclusive, 'late'])
			expect(groups.get(id)).toBe(MARKLESS_DEFERRED_PACK);
		expect(groups.get(common)).toBe('shared');
		expect(groups.get('wiring')).toBe('route:/a');
	}
});

test('a static edge keeps an undemanded target eager', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['page', { dependencies: ['capability'], dynamicDependencies: ['capability'] }],
			['capability', { dependencies: [] }],
		]),
		routes: new Map([['/page', ['page']]]),
		undemandedDynamicTargets: new Set(['capability']),
	});
	expect(groups.get('capability')).toBe('route:/page');
});

test('code outside the route closures keeps what it imports eager', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['view', { dependencies: [], dynamicDependencies: ['policy', 'rows'] }],
			['client-render', { dependencies: ['policy'] }],
			['policy', { dependencies: ['policy-part'] }],
			['policy-part', { dependencies: [] }],
			['rows', { dependencies: [] }],
		]),
		routes: new Map([['/view', ['view']]]),
		undemandedDynamicTargets: new Set(['policy', 'rows']),
	});
	expect(groups.get('policy')).toBe('route:/view');
	expect(groups.get('policy-part')).toBe('route:/view');
	expect(groups.get('rows')).toBe(MARKLESS_DEFERRED_PACK);
	expect(groups.has('client-render')).toBe(false);
});

test('route-qualified render data stays with the route that reaches it', async () => {
	for (const [left, right, component, part] of [
		['/one', '/two', 'nav', 'nav-symbol'],
		['/docs/b', '/docs/a', 'banner', 'banner-handler'],
	] as const) {
		const groups = await planRoutePackGroups({
			modules: new Map([
				[
					left,
					{ dependencies: [component], dynamicDependencies: [`${component}@${left}`] },
				],
				[
					right,
					{ dependencies: [component], dynamicDependencies: [`${component}@${right}`] },
				],
				[component, { dependencies: [part], source: component }],
				[part, { dependencies: [], source: component }],
				[
					`${component}@${left}`,
					{ dependencies: [], source: component, reachedFrom: left },
				],
				[
					`${component}@${right}`,
					{ dependencies: [], source: component, reachedFrom: right },
				],
			]),
			routes: new Map([
				[left, [left]],
				[right, [right]],
			]),
		});
		expect(groups.get(`${component}@${left}`)).toBe(`route:${left}`);
		expect(groups.get(`${component}@${right}`)).toBe(`route:${right}`);
		expect(groups.get(component)).toBe('shared');
		expect(groups.get(part)).toBe('shared');
	}
});

test('render data several routes reach rides only those routes when the others would pay more', async () => {
	for (const [left, right, other, component] of [
		['/one', '/two', '/three', 'nav'],
		['/docs/b', '/docs/a', '/blog', 'banner'],
	] as const) {
		const reached = `${component}@reached`;
		const routeSets = new Map<string, ReadonlyArray<string>>();
		const groups = await planRoutePackGroups({
			routeSets,
			pagesLoadOneRoute: true,
			modules: new Map([
				[left, { dependencies: ['runtime', reached] }],
				[right, { dependencies: ['runtime', reached] }],
				[other, { dependencies: ['runtime'] }],
				['runtime', { dependencies: [] }],
				[
					reached,
					{ dependencies: [], source: component, reachedFrom: 'route', size: 20_000 },
				],
			]),
			routes: new Map([
				[left, [left]],
				[right, [right]],
				[other, [other]],
			]),
		});
		expect(groups.get('runtime')).toBe('shared');
		expect(groups.get(reached)).toMatch(/^shared:\w+$/);
		expect([...routeSets.get(groups.get(reached)!)!].sort()).toEqual([left, right].sort());
	}
});

test('code only some routes reach gets its own pack when the others would pay more for it', async () => {
	for (const [left, right, other, scene, capability, helper] of [
		['/gallery', '/example', '/home', 'scene', 'row-refresh', 'row-refresh-part'],
		['/b/one', '/a/two', '/c/three', 'widget', 'mint', 'mint-helper'],
	] as const) {
		const routeSets = new Map<string, ReadonlyArray<string>>();
		const groups = await planRoutePackGroups({
			routeSets,
			pagesLoadOneRoute: true,
			modules: new Map([
				[left, { dependencies: ['runtime', scene] }],
				[right, { dependencies: ['runtime', scene] }],
				[other, { dependencies: ['runtime'] }],
				['runtime', { dependencies: [] }],
				[
					scene,
					{ dependencies: ['runtime'], dynamicDependencies: [capability], size: 20_000 },
				],
				[capability, { dependencies: [helper, 'runtime'], size: 20_000 }],
				[helper, { dependencies: [] }],
			]),
			routes: new Map([
				[left, [left]],
				[right, [right]],
				[other, [other]],
			]),
		});
		const subset = groups.get(scene)!;
		expect(subset).toMatch(/^shared:\w+$/);
		for (const id of [capability, helper]) expect(groups.get(id)).toBe(subset);
		expect(groups.get('runtime')).toBe('shared');
		expect(isStartupPack(subset)).toBe(true);
		expect([...routeSets.get(subset)!].sort()).toEqual([left, right].sort());
	}
});

test('code only some routes reach stays in the shared pack when a file of its own costs more', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['/one', { dependencies: ['helper'] }],
			['/two', { dependencies: ['helper'] }],
			['/three', { dependencies: [] }],
			['helper', { dependencies: [], size: 2_000 }],
		]),
		routes: new Map([
			['/one', ['/one']],
			['/two', ['/two']],
			['/three', ['/three']],
		]),
	});
	expect(groups.get('helper')).toBe('shared');
});

test("a page's own runtime never joins a pack the other pages load, however little it weighs", async () => {
	const plan = async (last: readonly string[], pageOwn = true) => {
		const routeSets = new Map<string, ReadonlyArray<string>>();
		const groups = await planRoutePackGroups({
			routeSets,
			pagesLoadOneRoute: true,
			modules: new Map([
				['/one', { dependencies: ['runtime', 'field', 'helper'] }],
				['/two', { dependencies: ['runtime', 'field', 'helper'] }],
				['/three', { dependencies: ['runtime', 'field', 'helper'] }],
				['/four', { dependencies: ['runtime', ...last] }],
				['runtime', { dependencies: [] }],
				['helper', { dependencies: [], size: 200 }],
				['field', { dependencies: ['runtime'], size: 200, pageOwn }],
			]),
			routes: new Map(['/one', '/two', '/three', '/four'].map((route) => [route, [route]])),
		});
		return { groups, routes: routeSets.get(groups.get('field')!) };
	};
	expect((await plan([], false)).groups.get('field')).toBe('shared');
	const { groups, routes } = await plan([]);
	expect([...routes!].sort()).toEqual(['/one', '/three', '/two']);
	expect(groups.get('helper')).toBe('shared');
	expect((await plan(['field'])).groups.get('field')).toBe('shared');
});

test("a page's own runtime shares no file with first-use code another page loads later", async () => {
	const plan = async (threeReachesCore: boolean) => {
		const routes = ['/one', '/two', '/three', '/four'];
		return planRoutePackGroups({
			routeSets: new Map(),
			pagesLoadOneRoute: true,
			modules: new Map([
				['/one', { dependencies: ['core', 'own'] }],
				['/two', { dependencies: ['core', 'own'] }],
				['/three', { dependencies: threeReachesCore ? ['core'] : [] }],
				['/four', { dependencies: [] }],
				['core', { dependencies: [], size: 100_000 }],
				['own', { dependencies: [], size: 8_000, pageOwn: true }],
			]),
			routes: new Map(routes.map((route) => [route, [route]])),
			closures: routes.map((route) => ({
				route,
				consumers: [
					{
						key: 'boot',
						kind: 'boot' as const,
						modules: route === '/one' || route === '/two' ? [route, 'core', 'own'] : [route],
					},
				],
			})),
		});
	};
	const later = await plan(true);
	expect(later.get('own')).toMatch(/^shared:/);
	expect(later.get('own')).not.toBe(later.get('core'));
	const never = await plan(false);
	expect(never.get('own')).toBe(never.get('core'));
});

// Code outside the routes runs on navigation, so what it imports is preloaded only where a landing needs it.
test('a module code outside the routes imports rides only the landings that need it', async () => {
	const routeSets = new Map<string, ReadonlyArray<string>>();
	const groups = await planRoutePackGroups({
		routeSets,
		pagesLoadOneRoute: true,
		modules: new Map([
			['/one', { dependencies: ['policy'] }],
			['/two', { dependencies: ['policy'] }],
			['/three', { dependencies: [] }],
			['policy', { dependencies: [], size: 100_000 }],
			['navigation', { dependencies: ['policy'] }],
		]),
		routes: new Map([
			['/one', ['/one']],
			['/two', ['/two']],
			['/three', ['/three']],
		]),
	});
	expect(groups.get('policy')).toMatch(/^shared:\w+$/);
	expect([...routeSets.get(groups.get('policy')!)!].sort()).toEqual(['/one', '/two']);
	expect(groups.has('navigation')).toBe(false);
});

test('a pack many routes share keeps a name short enough to be a file name', async () => {
	const pages = Array.from(
		{ length: 300 },
		(_, index) => `/docs/section-${index}/a-long-page-slug`,
	);
	const groups = await planRoutePackGroups({
		pagesLoadOneRoute: true,
		modules: new Map([
			...pages.map((page): [string, { dependencies: string[] }] => [
				page,
				{ dependencies: ['layout'] },
			]),
			['/home', { dependencies: [] }],
			['layout', { dependencies: [], size: 10_000_000 }],
		]),
		routes: new Map([
			...pages.map((page): [string, string[]] => [page, [page]]),
			['/home', ['/home']],
		]),
	});
	expect(groups.get('layout')).toMatch(/^shared:\w{1,16}$/);
});

test('render data and code the same routes reach share one pack', async () => {
	const groups = await planRoutePackGroups({
		pagesLoadOneRoute: true,
		modules: new Map([
			['/one', { dependencies: ['view', 'view@reached'] }],
			['/two', { dependencies: ['view', 'view@reached'] }],
			['/three', { dependencies: [] }],
			['view', { dependencies: [], source: 'view', size: 100_000 }],
			['view@reached', { dependencies: [], source: 'view', reachedFrom: 'route' }],
		]),
		routes: new Map([
			['/one', ['/one']],
			['/two', ['/two']],
			['/three', ['/three']],
		]),
	});
	expect(groups.get('view')).toMatch(/^shared:/);
	expect(groups.get('view@reached')).toBe(groups.get('view'));
});

// Pack names become import-map specifier keys, so a new pack must not rename the packs beside it.
test('a new tier pack leaves every other pack name alone', async () => {
	const module = (dependencies: string[], size = 100) => ({ dependencies, size });
	const input = (withD: boolean) => {
		const modules = new Map<string, TierModule>([
			['a', { ...module(['small', 'large']), source: 'a' }],
			['b', { ...module(['large']), source: 'b' }],
			['c', { ...module(['small', ...(withD ? ['large-cd'] : [])]), source: 'c' }],
			['small', { ...module([]), source: 'small' }],
			['large', { ...module([], 40_000), source: 'large' }],
			...(withD
				? ([
						['d', { ...module(['large-cd']), source: 'd' }],
						['large-cd', { ...module([], 40_000), source: 'large-cd' }],
					] as [string, TierModule][])
				: []),
		]);
		const boot = (route: string) => ({
			route,
			consumers: [
				{
					key: 'boot',
					kind: 'boot' as const,
					modules: [...closureOf(modules, route.slice(1))],
				},
			],
		});
		const routes = withD ? ['/a', '/b', '/c', '/d'] : ['/a', '/b', '/c'];
		return {
			modules,
			routes: new Map(routes.map((route) => [route, [route.slice(1)]])),
			closures: routes.map(boot),
			pagesLoadOneRoute: true,
		};
	};
	const before = await planRoutePackGroups(input(false));
	const after = await planRoutePackGroups(input(true));
	expect(after.get('large-cd')).toMatch(/^shared:\w+$/);
	expect(after.get('large-cd')).not.toBe(after.get('large'));
	for (const [id, name] of before) expect(after.get(id)).toBe(name);
});

function closureOf(modules: ReadonlyMap<string, TierModule>, root: string): Set<string> {
	const seen = new Set<string>();
	const pending = [root];
	while (pending.length) {
		const id = pending.pop()!;
		if (seen.has(id)) continue;
		seen.add(id);
		pending.push(...(modules.get(id)?.dependencies ?? []));
	}
	return seen;
}

// Every root of an entry-rooted build can load on the one page, so splitting its shared code only adds files.
test('an entry-rooted build keeps code some roots share in the one shared pack', async () => {
	for (const [left, right, other, scene] of [
		['main', 'resume', 'wake', 'scene'],
		['boot', 'settle', 'trigger', 'widget'],
	] as const) {
		const groups = await planRoutePackGroups({
			modules: new Map([
				[left, { dependencies: ['runtime', scene] }],
				[right, { dependencies: ['runtime', scene] }],
				[other, { dependencies: ['runtime'] }],
				['runtime', { dependencies: [] }],
				[scene, { dependencies: ['runtime'], size: 40_000 }],
			]),
			routes: new Map([
				[left, [left]],
				[right, [right]],
				[other, [other]],
			]),
		});
		expect(groups.get(scene)).toBe('shared');
	}
});

// An early click evaluates the page's resume module and its static imports before the handler runs, so a
// shared helper on that static path must not share a file with runtime the page reaches only through import().
test('keeps shared code a landing page reaches only through import() off its static path', async () => {
	for (const [page, other, helper, runtime, part] of [
		['/', '/docs', 'write-text', 'resume-runtime', 'resume-events'],
		['/home', '/about', 'dom-order', 'full-resume', 'arm-records'],
	] as const) {
		const groups = await planLean({
			pagesLoadOneRoute: true,
			modules: new Map([
				[page, { dependencies: [helper], dynamicDependencies: [runtime], source: page }],
				[other, { dependencies: [helper], dynamicDependencies: [runtime], source: other }],
				[helper, { dependencies: [], size: 800 }],
				[runtime, { dependencies: [helper, part], size: 60_000 }],
				[part, { dependencies: [], size: 30_000 }],
			]),
			routes: new Map([
				[page, [page]],
				[other, [other]],
			]),
		});
		expect(groups.get(helper)).toBe('shared');
		expect(groups.get(runtime)).toBe(lazyStartupPackName('shared'));
		expect(groups.get(part)).toBe(groups.get(runtime));
		expect(isStartupPack(groups.get(runtime)!)).toBe(true);
	}
});

test('keeps a pack whole when what its static path leaves out is too small for a file of its own', async () => {
	const groups = await planLean({
		pagesLoadOneRoute: true,
		modules: new Map([
			['/', { dependencies: ['helper'], dynamicDependencies: ['tail'], source: '/' }],
			['/docs', { dependencies: ['helper'], dynamicDependencies: ['tail'], source: '/docs' }],
			['helper', { dependencies: [], size: 800 }],
			['tail', { dependencies: [], size: 900 }],
		]),
		routes: new Map([
			['/', ['/']],
			['/docs', ['/docs']],
		]),
	});
	expect(groups.get('tail')).toBe('shared');
	expect(groups.get('helper')).toBe('shared');
});

test('only what a first event runs seeds the static path when modules say so', async () => {
	const groups = await planLean({
		pagesLoadOneRoute: true,
		modules: new Map([
			['/:resume', { dependencies: ['helper'], source: '/', firstEvent: true }],
			['/:resolver', { dependencies: ['render-runtime'], source: '/', firstEvent: false }],
			['/docs:resume', { dependencies: ['helper'], source: '/docs', firstEvent: true }],
			[
				'/docs:resolver',
				{ dependencies: ['render-runtime'], source: '/docs', firstEvent: false },
			],
			['helper', { dependencies: [], size: 800, firstEvent: false }],
			['render-runtime', { dependencies: [], size: 40_000, firstEvent: false }],
		]),
		routes: new Map([
			['/', ['/:resume', '/:resolver']],
			['/docs', ['/docs:resume', '/docs:resolver']],
		]),
	});
	expect(groups.get('helper')).toBe('shared');
	expect(groups.get('render-runtime')).toBe(lazyStartupPackName('shared'));
});

// Unpacked, each handler is its own file; packed, a handler whose imports weigh a file of their own would make
// every early click on the page wait for them.
test('keeps a handler with heavy imports off the static path the page’s other handlers share', async () => {
	for (const [light, heavy, data] of [
		['increment', 'load-feed', 'feed-render-data'],
		['toggle', 'fetch-rows', 'rows-template'],
	] as const) {
		const groups = await planLean({
			pagesLoadOneRoute: true,
			modules: new Map([
				['/:resume', { dependencies: [], source: '/', firstEvent: true }],
				[light, { dependencies: ['write'], source: '/', firstEvent: true, handler: true }],
				[heavy, { dependencies: [data], source: '/', firstEvent: true, handler: true }],
				['write', { dependencies: [], size: 600, firstEvent: false }],
				[data, { dependencies: [], size: 30_000, firstEvent: false }],
				['/docs:resume', { dependencies: [], source: '/docs', firstEvent: true }],
			]),
			routes: new Map([
				['/', ['/:resume', light, heavy]],
				['/docs', ['/docs:resume']],
			]),
		});
		expect(groups.get(light)).toBe('route:/');
		expect(groups.get('write')).toBe('route:/');
		expect(groups.get(heavy)).toBe(lazyStartupPackName('route:/'));
		expect(groups.get(data)).toBe(lazyStartupPackName('route:/'));
	}
});

// A component's handler loads through a computed import, never a static edge from the page. One only this page
// reaches rides the route pack its first event already waits for; one several routes share leaves its pack whole.
test('keeps a light handler only this page reaches through import() on its static path', async () => {
	for (const [component, data] of [
		['counter', 'counter-render-data'],
		['stepper', 'stepper-template'],
	] as const) {
		const modules = (sharedBy: readonly string[]) =>
			new Map<
				string,
				{
					dependencies: string[];
					dynamicDependencies?: string[];
					source?: string;
					size?: number;
					firstEvent: boolean;
					handler?: boolean;
				}
			>([
				...sharedBy.map(
					(
						route,
					): [
						string,
						{
							dependencies: string[];
							dynamicDependencies: string[];
							source: string;
							firstEvent: boolean;
						},
					] => [
						`${route}:resume`,
						{
							dependencies: [],
							dynamicDependencies: [`${component}:resume`],
							source: route,
							firstEvent: true,
						},
					],
				),
				[
					`${component}:resume`,
					{
						dependencies: [],
						dynamicDependencies: [data],
						source: component,
						firstEvent: true,
					},
				],
				[
					`${component}:click`,
					{ dependencies: ['write'], source: component, firstEvent: true, handler: true },
				],
				['write', { dependencies: [], size: 600, firstEvent: false }],
				[data, { dependencies: [], size: 40_000, firstEvent: false }],
				['/:resume', { dependencies: [], source: '/', firstEvent: true }],
			]);
		const own = await planLean({
			pagesLoadOneRoute: true,
			modules: modules(['/docs']),
			routes: new Map([
				['/docs', ['/docs:resume']],
				['/', ['/:resume']],
			]),
		});
		for (const id of [`${component}:click`, 'write', `${component}:resume`])
			expect(own.get(id)).toBe('route:/docs');
		expect(own.get(data)).toBe(lazyStartupPackName('route:/docs'));
		const shared = await planLean({
			pagesLoadOneRoute: true,
			modules: modules(['/docs', '/blog']),
			routes: new Map([
				['/docs', ['/docs:resume']],
				['/blog', ['/blog:resume']],
				['/', ['/:resume']],
			]),
		});
		expect(shared.get(`${component}:click`)).toBe(shared.get(data));
	}
});

type PlanInput = Parameters<typeof planRoutePackGroups>[0];

// Every landing action takes a lean dispatch path. Without closures, boot names all a route reaches, so tiers stay put.
function withLeanFirstEvents(
	input: PlanInput,
	action: { lean?: boolean } = { lean: true },
): PlanInput {
	if (input.closures)
		return {
			...input,
			closures: input.closures.map((route) => ({
				...route,
				consumers: route.consumers.map((consumer) =>
					consumer.kind === 'action' ? { ...consumer, ...action } : consumer,
				),
			})),
		};
	const siblings = new Map<string, string[]>();
	for (const [id, module] of input.modules)
		if (module.source)
			siblings.set(module.source, [...(siblings.get(module.source) ?? []), id]);
	const closures = [...input.routes].map(([route, roots]) => {
		const foreign = new Set(
			[...input.routes].filter(([other]) => other !== route).flatMap(([, ids]) => ids),
		);
		const reached = new Set<string>();
		const pending = [...roots];
		while (pending.length) {
			const id = pending.pop()!;
			const module = input.modules.get(id);
			if (reached.has(id) || foreign.has(id) || !module) continue;
			reached.add(id);
			pending.push(...module.dependencies, ...(module.dynamicDependencies ?? []));
			if (module.source) pending.push(...(siblings.get(module.source) ?? []));
		}
		return {
			route,
			consumers: [
				{ key: 'boot', kind: 'boot' as const, modules: [...reached] },
				{ key: 'action:first', kind: 'action' as const, ...action, modules: [] },
			],
		};
	});
	return { ...input, closures };
}

async function planLean(input: PlanInput) {
	return await planRoutePackGroups(withLeanFirstEvents(input));
}

function runtimeSplitInput(page: string, other: string, runtime: string, part: string): PlanInput {
	return {
		pagesLoadOneRoute: true,
		modules: new Map([
			[
				page,
				{
					dependencies: ['helper', `${page}:own`],
					dynamicDependencies: [runtime],
					source: page,
				},
			],
			[
				other,
				{
					dependencies: ['helper', `${other}:own`],
					dynamicDependencies: [runtime],
					source: other,
				},
			],
			[`${page}:own`, { dependencies: [], size: 400 }],
			[`${other}:own`, { dependencies: [], size: 400 }],
			['helper', { dependencies: [], size: 800 }],
			[runtime, { dependencies: ['helper', part], size: 60_000 }],
			[part, { dependencies: [], size: 30_000 }],
		]),
		routes: new Map([
			[page, [page]],
			[other, [other]],
		]),
	};
}

// A first event that needs the full runtime would wait for the lazy half; its pack stays whole.
test('keeps a pack whole when every page loading it has a first event that needs the full runtime', async () => {
	for (const [page, other, runtime, part] of [
		['/', '/feed', 'resume-runtime', 'resume-events'],
		['/orders', '/cart', 'full-resume', 'arm-records'],
	] as const) {
		const input = runtimeSplitInput(page, other, runtime, part);
		for (const groups of [
			await planRoutePackGroups(withLeanFirstEvents(input, { lean: false })),
			await planRoutePackGroups(input),
			await planRoutePackGroups({
				...input,
				closures: [...input.routes.keys()].map((route) => ({
					route,
					fallback: 'missing-demand-map:x.tsui',
					consumers: [],
				})),
			}),
		]) {
			expect(groups.get(runtime)).toBe('shared');
			expect(groups.get(part)).toBe('shared');
		}
		expect((await planLean(input)).get(runtime)).toBe(lazyStartupPackName('shared'));
	}
});

test('keeps a pack whole when no page loading it has an action to speed up', async () => {
	const input = runtimeSplitInput('/', '/about', 'resume-runtime', 'resume-events');
	const noActions = withLeanFirstEvents(input);
	const groups = await planRoutePackGroups({
		...noActions,
		closures: noActions.closures!.map((route) => ({
			...route,
			consumers: route.consumers.filter((consumer) => consumer.kind !== 'action'),
		})),
	});
	expect(groups.get('resume-runtime')).toBe('shared');
});

// Pages whose first events are lean still split a shared pack; a page that needs the runtime at once evaluates
// the lazy half with its own route pack.
test('splits a shared pack for lean pages and names the pages that must evaluate its lazy half eagerly', async () => {
	for (const [lean, full, runtime, part] of [
		['/', '/harbor', 'resume-runtime', 'resume-events'],
		['/docs', '/live', 'full-resume', 'stream-patches'],
	] as const) {
		const input = withLeanFirstEvents(runtimeSplitInput(lean, full, runtime, part));
		const eagerLazyRoutes = new Map<string, ReadonlyArray<string>>();
		const groups = await planRoutePackGroups({
			...input,
			eagerLazyRoutes,
			closures: input.closures!.map((route) =>
				route.route === full
					? {
							...route,
							consumers: route.consumers.map((consumer) =>
								consumer.kind === 'action'
									? { ...consumer, lean: false }
									: consumer,
							),
						}
					: route,
			),
		});
		expect(groups.get(runtime)).toBe(lazyStartupPackName('shared'));
		expect(groups.get(`${full}:own`)).toBe(`route:${full}`);
		expect(eagerLazyRoutes.get(lazyStartupPackName('shared'))).toEqual([full]);
	}
});

// App code changes with nearly every deploy; framework code only on an upgrade. A startup pack holding both
// would re-send the framework half to every returning visitor after an app deploy.
test('gives the framework half of a startup pack its own file when each half is worth one', async () => {
	for (const [page, other, helper, runtime] of [
		['/', '/records', 'app-helper', 'graph-core'],
		['/inbox', '/profile', 'format-date', 'resume-runtime'],
	] as const) {
		const groups = await planRoutePackGroups({
			modules: new Map([
				[page, { dependencies: [helper, runtime], size: 2_000, app: true }],
				[other, { dependencies: [helper, runtime], size: 2_000, app: true }],
				[helper, { dependencies: [runtime], size: 8_000, app: true }],
				[runtime, { dependencies: [], size: 60_000 }],
			]),
			routes: new Map([
				[page, [page]],
				[other, [other]],
			]),
			pagesLoadOneRoute: true,
		});
		expect(groups.get(helper)).toBe('shared');
		expect(groups.get(runtime)).not.toBe('shared');
		expect(isStartupPack(groups.get(runtime)!)).toBe(true);
		expect(startupPackOfLazy(groups.get(runtime)!)).toBe(groups.get(runtime));
	}
});

test('keeps a startup pack whole when its app or framework half is too small for a file', async () => {
	for (const [appSize, runtimeSize] of [
		[400, 60_000],
		[8_000, 400],
	]) {
		const groups = await planRoutePackGroups({
			modules: new Map([
				['/', { dependencies: ['helper', 'runtime'], size: 100, app: true }],
				['/about', { dependencies: ['helper', 'runtime'], size: 100, app: true }],
				['helper', { dependencies: [], size: appSize, app: true }],
				['runtime', { dependencies: [], size: runtimeSize }],
			]),
			routes: new Map([
				['/', ['/']],
				['/about', ['/about']],
			]),
			pagesLoadOneRoute: true,
		});
		expect(groups.get('helper')).toBe('shared');
		expect(groups.get('runtime')).toBe('shared');
	}
});

test('an app module importing several deferred targets gets one deferred pack per target', async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['page', { dependencies: ['table'], source: 'page', app: true }],
			[
				'table',
				{
					dependencies: [],
					dynamicDependencies: ['one', 'two', 'runtime-a', 'runtime-b'],
					source: 'table',
					app: true,
				},
			],
			['one', { dependencies: ['one-part', 'common'], source: 'one', app: true }],
			['one-part', { dependencies: [], source: 'one-part', app: true }],
			['two', { dependencies: ['common'], source: 'two', app: true }],
			['common', { dependencies: [], source: 'common', app: true }],
			['runtime-a', { dependencies: [], source: 'runtime-a' }],
			['runtime-b', { dependencies: [], source: 'runtime-b' }],
		]),
		routes: new Map([['/page', ['page']]]),
		undemandedDynamicTargets: new Set(['one', 'two', 'runtime-a', 'runtime-b']),
	});
	const one = groups.get('one');
	expect(isMarklessDeferredPack(one)).toBe(true);
	expect(one).not.toBe(MARKLESS_DEFERRED_PACK);
	expect(groups.get('one-part')).toBe(one);
	expect(isMarklessDeferredPack(groups.get('two'))).toBe(true);
	expect(groups.get('two')).not.toBe(one);
	// App code both targets share gets a pack of its own; framework code keeps the shared deferred pack.
	const common = groups.get('common');
	expect(isMarklessDeferredPack(common)).toBe(true);
	expect([MARKLESS_DEFERRED_PACK, one, groups.get('two')]).not.toContain(common);
	expect(groups.get('runtime-a')).toBe(MARKLESS_DEFERRED_PACK);
	expect(groups.get('runtime-b')).toBe(MARKLESS_DEFERRED_PACK);
});

test("an app module's one deferred import keeps its app code out of the framework's deferred pack", async () => {
	const groups = await planRoutePackGroups({
		modules: new Map([
			['page', { dependencies: ['start'], source: 'page', app: true }],
			[
				'start',
				{ dependencies: [], dynamicDependencies: ['engine'], source: 'start', app: true },
			],
			['engine', { dependencies: ['helper'], source: 'engine', app: true }],
			['helper', { dependencies: [], source: 'helper', app: true }],
			[
				'runtime',
				{ dependencies: [], dynamicDependencies: ['capability'], source: 'runtime' },
			],
			['capability', { dependencies: [], source: 'capability' }],
		]),
		routes: new Map([['/page', ['page', 'runtime']]]),
		undemandedDynamicTargets: new Set(['engine', 'capability']),
	});
	expect(groups.get('capability')).toBe(MARKLESS_DEFERRED_PACK);
	const engine = groups.get('engine');
	expect(isMarklessDeferredPack(engine)).toBe(true);
	expect(engine).not.toBe(MARKLESS_DEFERRED_PACK);
	expect(groups.get('helper')).toBe(engine);
});

// Art only a client render or a lazily loaded symbol draws must stay out of the packs a landing preloads.
test('code a landing reaches only lazily stays out of every startup pack when one landing symbol carries no module', async () => {
	const page = '/app/pages/home.tsui';
	const figure = '/app/figures/printout.tsui';
	const art = '/app/figures/printout.art.ts';
	const symbol = (file: string, id: string) => `\0${symbolVirtualModuleId(file, id)}`;
	const modules = new Map([
		[
			`${page}?markless-resume`,
			{
				dependencies: [`${figure}?markless-symbols`],
				dynamicDependencies: [symbol(page, 'symbol:0'), symbol(page, 'symbol:1')],
				source: page,
				size: 2_000,
			},
		],
		[
			`${page}?markless-route`,
			{
				dependencies: [`${figure}?markless-render-data`],
				source: page,
				navigationOnly: true,
				size: 2_000,
			},
		],
		[
			`${figure}?markless-symbols`,
			{
				dependencies: [],
				dynamicDependencies: [symbol(figure, 'symbol:0')],
				source: figure,
				size: 500,
			},
		],
		[`${figure}?markless-render-data`, { dependencies: [art], source: figure, size: 4_000 }],
		[symbol(page, 'symbol:0'), { dependencies: [], source: page, size: 3_000 }],
		[symbol(page, 'symbol:1'), { dependencies: [], source: page, size: 3_000 }],
		[symbol(figure, 'symbol:0'), { dependencies: [art], source: figure, size: 8_000 }],
		[art, { dependencies: [], source: art, size: 300_000 }],
	]);
	const routes = new Map([
		['pages/home.tsui', [`${page}?markless-resume`, `${page}?markless-route`]],
	]);
	const demandMap = (resume: string[]) => ({
		version: 1 as const,
		recordKinds: [],
		symbols: [],
		payloadRecords: [],
		actions: [],
		unknownRecordModuleIds: [],
		firstUsePage: {
			resume: { symbolIds: resume, runtimeModuleIds: [] },
			pageSpaceReaders: [],
			passedProps: [],
			callbackSlots: [],
		},
	});
	for (const resume of [['symbol:1'], ['symbol:1', 'symbol:9']]) {
		const closures = computeInteractionClosures({
			root: '/app',
			modules,
			routes,
			demand: [
				{ source: `${page}?markless-symbols`, map: demandMap(resume) },
				{ source: `${figure}?markless-symbols`, map: demandMap([]) },
			],
		});
		const groups = await planRoutePackGroups({ modules, routes, closures, pagesLoadOneRoute: true });
		for (const id of [art, symbol(figure, 'symbol:0')])
			expect(isStartupPack(groups.get(id)!), `${id} with resume ${resume}`).toBe(false);
	}
});

// A pack's style modules become one stylesheet every route loading the pack links.
test('style modules share a pack only when every route reaching them imports them back to back', async () => {
	const sheet = { dependencies: [], stylesheet: true, size: 40 };
	const groups = await planRoutePackGroups({
		modules: new Map([
			['/app/routes/x', { dependencies: ['/s/head.css', '/s/own-x.css', '/s/tail.css', '/lib/util'], source: '/app/routes/x' }],
			['/app/routes/y', { dependencies: ['/s/head.css', '/s/tail.css', '/s/pair-1.css', '/s/pair-2.css', '/lib/util'], source: '/app/routes/y' }],
			['/app/routes/z', { dependencies: ['/lib/util', '/s/pair-1.css', '/s/pair-2.css'], source: '/app/routes/z' }],
			['/lib/util', { dependencies: [], source: '/lib/util', size: 40 }],
			['/s/head.css', sheet],
			['/s/own-x.css', sheet],
			['/s/tail.css', sheet],
			['/s/pair-1.css', sheet],
			['/s/pair-2.css', sheet],
		]),
		routes: new Map([
			['x', ['/app/routes/x']],
			['y', ['/app/routes/y']],
			['z', ['/app/routes/z']],
		]),
		pagesLoadOneRoute: true,
	});
	const pack = (id: string) => groups.get(id)!;
	// Route x puts its own sheet between head and tail, so the two y also imports stay apart.
	expect(
		new Set(['/s/head.css', '/s/own-x.css', '/s/tail.css', '/s/pair-1.css'].map(pack)).size,
	).toBe(4);
	expect(pack('/s/pair-1.css')).toBe(pack('/s/pair-2.css'));
	// The one run only route x reaches rides its route pack instead of a file of its own.
	expect(pack('/s/own-x.css')).toBe(pack('/app/routes/x'));
});

test('an entry-rooted build leaves style modules where it packs code, since a page may load all its roots', async () => {
	const modules = (stylesheet: boolean) =>
		new Map([
			['/app/one', { dependencies: ['/s/a.css', '/s/b.css'], source: '/app/one' }],
			['/app/two', { dependencies: ['/s/b.css', '/s/a.css'], source: '/app/two' }],
			['/s/a.css', { dependencies: [], stylesheet, size: 40 }],
			['/s/b.css', { dependencies: [], stylesheet, size: 40 }],
		]);
	const routes = new Map([
		['one', ['/app/one']],
		['two', ['/app/two']],
	]);
	expect(await planRoutePackGroups({ modules: modules(true), routes })).toEqual(
		await planRoutePackGroups({ modules: modules(false), routes }),
	);
});

// A page's symbol table reaches its components in render order; its source imports them in another.
test('style modules follow the order a source imports them, not the order the graph reaches them', async () => {
	const sheet = { dependencies: [], stylesheet: true, size: 40 };
	const modules = new Map([
		['/app/home?symbols', { dependencies: ['/c/one', '/c/two'], source: '/app/home' }],
		['/app/menu?symbols', { dependencies: ['/c/two', '/c/one'], source: '/app/menu' }],
		['/c/one', { dependencies: ['/c/one.css'], source: '/c/one' }],
		['/c/two', { dependencies: ['/c/two.css'], source: '/c/two' }],
		['/c/one.css', sheet],
		['/c/two.css', sheet],
	]);
	const routes = new Map([
		['home', ['/app/home?symbols']],
		['menu', ['/app/menu?symbols']],
	]);
	const graphOrder = await planRoutePackGroups({ modules, routes, pagesLoadOneRoute: true });
	expect(graphOrder.get('/c/one.css')).not.toBe(graphOrder.get('/c/two.css'));
	const sourceOrder = await planRoutePackGroups({
		modules,
		routes,
		pagesLoadOneRoute: true,
		styleOrder: (source) =>
			source === '/app/home' || source === '/app/menu' ? ['/c/one.css', '/c/two.css'] : undefined,
	});
	expect(sourceOrder.get('/c/one.css')).toBe(sourceOrder.get('/c/two.css'));
});
