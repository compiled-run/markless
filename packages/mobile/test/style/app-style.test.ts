import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
	checkFactoredPlanEntries,
	nativeAppStyle,
	nativeAppStyleFiles,
	nativeAppStyleSize,
	productByArithmetic,
	readDragonStyleExport,
	withoutMatches,
	type DragonStyleExport,
	type NativeAppStyle,
} from '../../src/style/app.ts';

const tag = [
	{
		kind: 'background-color',
		key: 'backgroundColor',
		color: { r: 216, g: 243, b: 220, alpha: 255 },
	},
];
const page = (component: string, background: number): DragonStyleExport => ({
	schema: 'dragon.native-style-export/1',
	units: 'px',
	compiler: `digest-${component}`,
	component,
	warnings: [],
	fonts: [{ id: 'sha256:aa', file: 'vendor/fonts/a.ttf' }],
	targets: {
		ios: {
			backend: 'uikit',
			viewport: { width: 402, height: 778 },
			dpr: 3,
			readiness: { kind: 'analysis-only', reason: 'lanes' },
			states: [],
			initial: 0,
			next: [[]],
			assignments: [
				{
					values: {},
					canvas: { r: 18, g: 52, b: 86, alpha: 255 },
					nodes: [
						{
							id: 'h0',
							parent: null,
							writes: [
								{
									kind: 'background-color',
									key: 'backgroundColor',
									color: { r: background, g: 0, b: 0, alpha: 255 },
								},
							],
						},
						{ id: 'component-edge:0/h0', parent: 'h0', writes: tag },
					],
				},
			],
		},
	},
});

test('a component styled alike on two pages carries its writes once; each page keeps its own', () => {
	const pages = [
		{ pattern: '/', exported: page('Shelf', 1) },
		{ pattern: '/basil', exported: page('Basil', 2) },
	];
	const style = nativeAppStyle(pages);
	const ios = style.targets.ios!;
	expect(ios.writes).toHaveLength(3);
	const tagIndex = (route: number) => ios.nodes[ios.routes[route]!.assignments[0]!.nodes[1]!]!.writes;
	expect(tagIndex(0)).toBe(tagIndex(1));
	// The tag is the same node on both pages, so both name one pool entry; each page's own background is its own.
	expect(ios.nodes).toHaveLength(3);
	expect(ios.routes.map((route) => route.assignments[0]!.nodes)).toEqual([
		[0, 1],
		[2, 1],
	]);
	expect(ios.writes[tagIndex(0)]).toEqual(tag);
	expect(ios.routes.map((route) => route.pattern)).toEqual(['/', '/basil']);
	expect(ios.routes.map((route) => route.assignments[0]!.canvas)).toEqual([
		{ r: 18, g: 52, b: 86, alpha: 255 },
		{ r: 18, g: 52, b: 86, alpha: 255 },
	]);
	expect(style.fonts).toEqual([{ id: 'sha256:aa', file: 'vendor/fonts/a.ttf' }]);
	const size = nativeAppStyleSize(pages, style);
	expect(size.targets.ios).toEqual({ writeLists: 3, writeListReferences: 4 });
	expect(size.app).toBeLessThan(size.perPageTotal);
});

test('pages laid out for different devices are refused by name', () => {
	const other = page('Basil', 2);
	const moved = {
		...other,
		targets: { ios: { ...other.targets.ios!, dpr: 2 } },
	};
	expect(() =>
		nativeAppStyle([
			{ pattern: '/', exported: page('Shelf', 1) },
			{ pattern: '/basil', exported: moved },
		]),
	).toThrow('/basil: the ios export was laid out for another device');
});

test("a Mac build's plan reach is the target's, once, and no route carries it; a phone build has none", () => {
	const reach = { densities: [1, 2], widths: { min: 320, max: 2560 }, heights: { min: 320, max: 1600 } };
	const planned = (component: string, background: number, planReach?: typeof reach): DragonStyleExport => {
		const exported = page(component, background);
		return { ...exported, targets: { ios: { ...exported.targets.ios!, plan: {}, ...(planReach ? { planReach } : {}) } } };
	};
	const mac = nativeAppStyle([
		{ pattern: '/', exported: planned('Shelf', 1, reach) },
		{ pattern: '/basil', exported: planned('Basil', 2, reach) },
	]).targets.ios!;
	expect(mac.planReach).toEqual(reach);
	expect(mac.routes.map((route) => 'planReach' in route)).toEqual([false, false]);
	const phone = nativeAppStyle([{ pattern: '/', exported: planned('Shelf', 1) }]).targets.ios!;
	expect('planReach' in phone).toBe(false);
	expect(() =>
		nativeAppStyle([
			{ pattern: '/', exported: planned('Shelf', 1, reach) },
			{ pattern: '/basil', exported: planned('Basil', 2) },
		]),
	).toThrow("/basil: the ios export's plan reaches another device than the other pages'");
});

test('an export without a canvas colour is refused by name', () => {
	const other = page('Basil', 2);
	const [assignment] = other.targets.ios!.assignments;
	const { canvas: _canvas, ...bare } = assignment!;
	const without = {
		...other,
		targets: { ios: { ...other.targets.ios!, assignments: [bare] } },
	} as unknown as DragonStyleExport;
	expect(() => nativeAppStyle([{ pattern: '/basil', exported: without }])).toThrow(
		"/basil: the ios export's assignment 0 has no canvas",
	);
});

test("a sheet's content at each resting height shares the page's write lists and keeps its own viewport", () => {
	const atHeight = (height: number): DragonStyleExport => {
		const exported = page('ShelfSheet0', 1);
		return {
			...exported,
			targets: {
				ios: { ...exported.targets.ios!, viewport: { width: 386, height } },
			},
		};
	};
	const pages = [
		{
			pattern: '/',
			exported: page('Shelf', 1),
			sheets: [
				{ node: 'sheet:component-edge:1', snapPoint: 0.5, exported: atHeight(418) },
				{ node: 'sheet:component-edge:1', snapPoint: 1, exported: atHeight(778) },
			],
		},
	];
	const style = nativeAppStyle(pages);
	const route = style.targets.ios!.routes[0]!;
	expect(style.targets.ios!.writes).toHaveLength(2);
	expect(route.sheets).toHaveLength(1);
	const [half, full] = route.sheets![0]!.heights;
	expect([half!.snapPoint, full!.snapPoint]).toEqual([0.5, 1]);
	expect([half!.viewport, full!.viewport]).toEqual([
		{ width: 386, height: 418 },
		{ width: 386, height: 778 },
	]);
	expect(half!.assignments[0]!.nodes[1]!.writes).toBe(route.assignments[0]!.nodes[1]!.writes);
	expect(nativeAppStyleSize(pages, style).targets.ios).toEqual({
		writeLists: 2,
		writeListReferences: 6,
	});
});

test('a sheet laid out at another pixel ratio than its page is refused by name', () => {
	const other = page('ShelfSheet0', 1);
	expect(() =>
		nativeAppStyle([
			{
				pattern: '/',
				exported: page('Shelf', 1),
				sheets: [
					{
						node: 'sheet:component-edge:1',
						snapPoint: 1,
						exported: { ...other, targets: { ios: { ...other.targets.ios!, dpr: 2 } } },
					},
				],
			},
		]),
	).toThrow("/: sheet:component-edge:1's ios export at 1 was laid out for another device");
});

test("the pages' system faces are listed once each by id, and one id rebuilt two ways is refused", () => {
	const ui = {
		id: 'system:system-ui:700',
		ios: { face: { kind: 'system', weight: 0.4, design: 'default' } },
		android: { file: 'Roboto-Regular.ttf', index: 0, axes: { wght: 700 }, sha256: 'a' },
	};
	const serif = {
		id: 'system:serif:400',
		ios: { face: { kind: 'name', postScriptName: 'TimesNewRomanPSMT' } },
	};
	const style = nativeAppStyle([
		{ pattern: '/', exported: { ...page('Home', 255), systemFonts: [ui, serif] } },
		{ pattern: '/about', exported: { ...page('About', 255), systemFonts: [ui] } },
	]);
	expect(style.systemFonts).toEqual([serif, ui]);
	expect(
		nativeAppStyle([{ pattern: '/', exported: page('Home', 255) }]).systemFonts,
	).toBeUndefined();
	expect(() =>
		nativeAppStyle([
			{ pattern: '/', exported: { ...page('Home', 255), systemFonts: [ui] } },
			{
				pattern: '/about',
				exported: {
					...page('About', 255),
					systemFonts: [{ ...ui, android: { ...ui.android, file: 'Other.ttf' } }],
				},
			},
		]),
	).toThrow('system face system:system-ui:700 is rebuilt two ways');
});

test("each route lists the faces its page and sheets name, once each, and a page naming none lists nothing", () => {
	const ui = { id: 'system:system-ui:400', android: { file: 'Roboto-Regular.ttf', index: 0, axes: {}, sha256: 'a' } };
	const sheet = { ...page('Sheet', 255), fonts: [{ id: 'sha256:bb', file: 'vendor/fonts/b.ttf' }] };
	const style = nativeAppStyle([
		{ pattern: '/', exported: { ...page('Home', 255), systemFonts: [ui] }, sheets: [{ node: 's1', snapPoint: 1, exported: sheet }] },
		{ pattern: '/about', exported: { ...page('About', 255), fonts: [] } },
	]);
	const [home, about] = style.targets['ios']!.routes;
	expect(home!.faces).toEqual(['sha256:aa', 'sha256:bb', 'system:system-ui:400']);
	expect(about).not.toHaveProperty('faces');
});

test("a page's slots ride on its route, and a page without them has none", () => {
	const slots = [{ id: 'slot:h0#0', initial: 25 }];
	const style = nativeAppStyle([
		{ pattern: '/', exported: { ...page('Home', 10), slots } },
		{ pattern: '/about', exported: page('About', 20) },
	]);
	const [home, about] = style.targets['ios']!.routes;
	expect(home!.slots).toEqual(slots);
	expect(about).not.toHaveProperty('slots');
});

test("a factored page's route keeps each table, its states written once, and the product, its nodes in the app's pool", () => {
	const exported = JSON.parse(
		readFileSync(new URL('../../src/adapters/android/test/fixtures/state-groups.native-style.json', import.meta.url), 'utf8'),
	) as DragonStyleExport;
	const style = nativeAppStyle([{ pattern: '/', exported }]);
	for (const name of ['ios', 'android']) {
		const app = style.targets[name]!;
		const route = app.routes[0]! as unknown as {
			readonly groups: ReadonlyArray<{ readonly assignments: ReadonlyArray<{ readonly nodes: ReadonlyArray<number> }>; readonly interaction?: { readonly states: ReadonlyArray<{ readonly nodes: ReadonlyArray<number> }> } }>;
			readonly product: unknown;
			readonly plan: unknown;
		} & { readonly assignments: ReadonlyArray<{ readonly nodes: ReadonlyArray<number> }>; readonly interaction?: { readonly states: ReadonlyArray<{ readonly nodes: ReadonlyArray<number> }> } };
		const source = exported.targets[name]! as unknown as {
			readonly groups: ReadonlyArray<{ readonly assignments: ReadonlyArray<{ readonly nodes: ReadonlyArray<{ readonly writes: unknown }> }>; readonly interaction?: { readonly states: ReadonlyArray<{ readonly nodes: ReadonlyArray<{ readonly writes: unknown }> }> } }>;
			readonly product: unknown;
			readonly plan: unknown;
		} & { readonly assignments: ReadonlyArray<{ readonly nodes: ReadonlyArray<{ readonly writes: unknown }> }>; readonly interaction?: { readonly states: ReadonlyArray<{ readonly nodes: ReadonlyArray<{ readonly writes: unknown }> }> } };
		expect(route.product).toEqual(source.product);
		expect(route.plan).toEqual(source.plan);
		// Every node of every table, and of each table's interaction states, is the export's, through the app's pools.
		const expand = (index: number) => {
			const { writes, ...node } = app.nodes[index]!;
			return { ...node, writes: app.writes[writes as number] };
		};
		const tables = [[route, source] as const, ...route.groups.map((g, k) => [g, source.groups[k]!] as const)];
		expect(tables).toHaveLength(4);
		const levels = (table: unknown) => (table as { readonly interaction?: { readonly levels: ReadonlyArray<Record<string, unknown>> } }).interaction?.levels ?? [];
		for (const [interned, original] of tables) {
			expect(interned.assignments.map((a) => a.nodes.map(expand))).toEqual(original.assignments.map((a) => a.nodes));
			expect((interned.interaction?.states ?? []).map((s) => s.nodes.map(expand))).toEqual((original.interaction?.states ?? []).map((s) => s.nodes));
			// A level keeps what hosts read of it, its states and their plan entries; the product's pool carries the rest.
			expect(levels(interned)).toEqual(
				levels(original).map(({ states, planAssignments }) => ({ states, ...(planAssignments === undefined ? {} : { planAssignments }) })),
			);
		}
		expect(tables.some(([, original]) => levels(original).some((level) => 'tables' in level))).toBe(true);
	}
});

test("a Dragon export file's interaction states read back with their nodes, shared from the file's pool", () => {
	const node = (id: string, red: number) => ({
		id,
		parent: id === 'h0' ? null : 'h0',
		writes: [{ kind: 'background-color', key: 'backgroundColor', color: { r: red, g: 0, b: 0, alpha: 255 } }],
	});
	const full = page('Links', 1);
	const ios = full.targets.ios!;
	const file = {
		...full,
		targets: {
			ios: {
				...ios,
				interactionNodes: [node('h0', 1), node('h1', 2), node('h1', 3)],
				interaction: { levels: [{ addresses: ['h1'], states: [{ values: {}, canvas: null, nodes: [0, 1] }, { values: {}, canvas: null, nodes: [0, 2] }] }] },
			},
		},
	};
	const read = readDragonStyleExport(new TextEncoder().encode(JSON.stringify(file)));
	const states = read.targets.ios!.interaction!.levels[0]!.states;
	expect(states.map((state) => state.nodes)).toEqual([
		[node('h0', 1), node('h1', 2)],
		[node('h0', 1), node('h1', 3)],
	]);
	expect(states[0]!.nodes[0]).toBe(states[1]!.nodes[0]);
	expect('interactionNodes' in read.targets.ios!).toBe(false);
	const broken = { ...file, targets: { ios: { ...file.targets.ios, interaction: { levels: [{ states: [{ nodes: [7] }] }] } } } };
	expect(() => readDragonStyleExport(new TextEncoder().encode(JSON.stringify(broken)))).toThrow(
		"Links: the ios export's assignment 0 interaction state 0 names node 7, which interactionNodes has not",
	);
});

test("a phone's app style is an index with the pools and one file per route, each holding that route's styles", () => {
	const style = nativeAppStyle([
		{ pattern: '/', exported: page('Shelf', 1) },
		{ pattern: '/basil', exported: page('Basil', 2) },
	]);
	const files = new Map(nativeAppStyleFiles(style, 'ios', 'app/style.json', 'app/styles').files);
	const read = (path: string) => JSON.parse(new TextDecoder().decode(files.get(path)!)) as Record<string, unknown>;
	const index = read('app/style.json') as unknown as NativeAppStyle;
	const ios = index.targets.ios!;
	expect([...files.keys()]).toEqual(['app/style.json', 'app/styles/0.json', 'app/styles/1.json']);
	expect(ios.routes).toEqual([
		{ pattern: '/', file: 'app/styles/0.json' },
		{ pattern: '/basil', file: 'app/styles/1.json' },
	]);
	expect([ios.writes, ios.nodes, index.fonts]).toEqual([style.targets.ios!.writes, style.targets.ios!.nodes, style.fonts]);
	// The build adds the entries a phone reads for clipping; neither page clips.
	expect([read('app/styles/0.json'), read('app/styles/1.json')]).toEqual(
		style.targets.ios!.routes.map((route) => ({ ...route, clipping: [] })),
	);
	expect(() => nativeAppStyleFiles(style, 'android', 'app/style.json', 'app/styles')).toThrow('the app style has no android target');
});

test("a route's interaction states ship in their own file, each at its byte offset, and each level keeps its count", () => {
	const shelf = page('Shelf', 1);
	const ios = shelf.targets.ios!;
	const state = (r: number) => ({ ...ios.assignments[0]!, canvas: { r, g: 0, b: 0, alpha: 255 } });
	const pressed: DragonStyleExport = {
		...shelf,
		targets: { ios: { ...ios, interaction: { levels: [{ tables: [], addresses: ['h0'], matches: [{ active: [] }, { active: ['h0'] }], states: [state(1), state(200)] }] } } },
	} as unknown as DragonStyleExport;
	const style = nativeAppStyle([{ pattern: '/', exported: pressed }]);
	const shipped = nativeAppStyleFiles(style, 'ios', 'app/style.json', 'app/styles');
	const files = new Map(shipped.files);
	expect([...files.keys()]).toEqual(['app/style.json', 'app/styles/0.json', 'app/styles/0.states.json']);
	const route = JSON.parse(new TextDecoder().decode(files.get('app/styles/0.json')!)) as {
		interaction: { levels: Array<{ states: unknown }>; states: { file: string; offsets: number[] } };
	};
	const inline = style.targets.ios!.routes[0]!.interaction!.levels[0]!.states;
	expect(route.interaction.levels[0]!.states).toBe(2);
	// What each state matches stays beside the app for the harness; no phone reads it.
	expect(Object.keys(route.interaction.levels[0]!)).not.toContain('matches');
	expect(shipped.matches.map(([file, bytes]) => [file, JSON.parse(new TextDecoder().decode(bytes))])).toEqual([
		['app/styles/0.json', [[{ active: [] }, { active: ['h0'] }]]],
	]);
	expect(route.interaction.states.file).toBe('app/styles/0.states.json');
	const bytes = files.get('app/styles/0.states.json')!;
	const { offsets } = route.interaction.states;
	expect(offsets).toHaveLength(3);
	expect(offsets.at(-1)).toBe(bytes.length);
	for (const [k, want] of inline.entries())
		expect(JSON.parse(new TextDecoder().decode(bytes.subarray(offsets[k], offsets[k + 1])))).toEqual(want);
});

test("a factored page's product is written as arithmetic, and one whose transitions are not arithmetic is kept", () => {
	const fixture = JSON.parse(
		readFileSync(new URL('../../src/adapters/ios/Tests/MarklessCoreTests/Fixtures/state-groups.native-style.json', import.meta.url), 'utf8'),
	) as { targets: { ios: NativeAppStyle['targets'][string]['routes'][number] & { product: Record<string, unknown> } } };
	const route = fixture.targets.ios;
	const written = productByArithmetic(route) as unknown as { product: Record<string, unknown> };
	expect(written).not.toBe(route);
	expect(Object.keys(written.product)).not.toContain('next');
	expect(Object.keys(written.product)).not.toContain('assignments');
	const tables = written.product['tables'] as Array<{ states: number[]; entries: number[] }>;
	expect(tables).toHaveLength((route.groups?.length ?? 0) + 1);
	const radix = (route.product['states'] as Array<{ domain: unknown[] }>).map((state) => state.domain.length);
	for (const table of tables) expect(table.entries).toHaveLength(table.states.reduce((n, s) => n * radix[s]!, 1));
	const next = structuredClone(route.product['next']) as number[][][];
	next[0]![0]![0] = next[0]![0]![0] === 0 ? 1 : 0;
	const odd = { ...route, product: { ...route.product, next } } as typeof route;
	expect(productByArithmetic(odd)).toBe(odd);
});

test("a factored page ships without what its states match, in its tables' pools and its product's", () => {
	const fixture = JSON.parse(
		readFileSync(new URL('../../src/adapters/ios/Tests/MarklessCoreTests/Fixtures/state-groups.native-style.json', import.meta.url), 'utf8'),
	) as { targets: { ios: NativeAppStyle['targets'][string]['routes'][number] } };
	const keys = (value: unknown): string[] =>
		Array.isArray(value)
			? value.flatMap(keys)
			: typeof value === 'object' && value !== null
				? Object.entries(value).flatMap(([key, field]) => [key, ...keys(field)])
				: [];
	const route = productByArithmetic(fixture.targets.ios);
	expect(keys(route)).toContain('matches');
	expect(keys(withoutMatches(route))).not.toContain('matches');
});

test("a route names the entries holding a box with a padding-box clip, counting its states after its assignments", () => {
	const shelf = page('Shelf', 1);
	const ios = shelf.targets.ios!;
	const assignment = ios.assignments[0]!;
	const clipped = {
		...assignment,
		nodes: assignment.nodes.map((node) => ({ ...node, writes: [...node.writes, { kind: 'padding-box-clip', key: 'clip' }] })),
	};
	const pressed = {
		...shelf,
		targets: { ios: { ...ios, interaction: { levels: [{ tables: [], addresses: ['h0'], matches: [[], []], states: [assignment, clipped] }] } } },
	} as unknown as DragonStyleExport;
	const files = new Map(nativeAppStyleFiles(nativeAppStyle([{ pattern: '/', exported: pressed }]), 'ios', 'app/style.json', 'app/styles').files);
	const route = JSON.parse(new TextDecoder().decode(files.get('app/styles/0.json')!)) as { clipping: number[] };
	expect(route.clipping).toEqual([2]);
});

test("a route's plan ships in its own file as the text Dragon is sent, each entry at its byte range, with each phone's inline boxes", () => {
	const shelf = page('Shelf', 1);
	const ios = shelf.targets.ios!;
	const box = (kind: string, id: string, children: unknown[] = []) => ({ kind, id, children });
	const plan = {
		version: 'dragon.markless-plan/1',
		variants: [{ root: box('block', 'h0', [box('inline', 'h1', [box('br', 'h2')])]) }, { root: box('block', 'h0') }],
		assignments: [{ variant: 1, label: 'é' }, { variant: 0 }],
	};
	const planned = { ...shelf, targets: { ios: { ...ios, plan }, android: { ...ios, backend: 'android-views', plan } } };
	const style = nativeAppStyle([{ pattern: '/', exported: planned as unknown as DragonStyleExport }]);
	for (const [platform, inline] of [
		['ios', ['h1']],
		['android', ['h1', 'h2']],
	] as const) {
		const shipped = nativeAppStyleFiles(style, platform, 'app/style.json', 'app/styles');
		const files = new Map(shipped.files);
		expect([...files.keys()]).toEqual(['app/style.json', 'app/styles/0.json', 'app/styles/0.plan.json']);
		expect(shipped.scans).toEqual([{ plan: 'app/styles/0.plan.json', scan: 'app/styles/0.plan.scan' }]);
		const route = JSON.parse(new TextDecoder().decode(files.get('app/styles/0.json')!)) as {
			plan: { version: string; file: string; scan: string; assignments: [number, number]; entries: number[]; inlineBoxes: string[][]; entryVariants: number[] };
		};
		expect(route.plan.scan).toBe('app/styles/0.plan.scan');
		const bytes = files.get('app/styles/0.plan.json')!;
		const text = (from: number, to: number) => new TextDecoder().decode(bytes.subarray(from, to));
		expect(JSON.parse(text(0, bytes.length))).toEqual(plan);
		expect(route.plan.version).toBe(plan.version);
		expect(route.plan.file).toBe('app/styles/0.plan.json');
		expect(text(...route.plan.assignments)).toBe(plan.assignments.map((entry) => JSON.stringify(entry)).join(','));
		expect(plan.assignments.map((_, k) => JSON.parse(text(route.plan.entries[2 * k]!, route.plan.entries[2 * k + 1]!)))).toEqual(plan.assignments);
		expect(route.plan.inlineBoxes).toEqual([inline, []]);
		expect(route.plan.entryVariants).toEqual([1, 0]);
	}
});

test("a route's plan file holds each distinct layout variant once, its entries naming the first copy", () => {
	const shelf = page('Shelf', 1);
	const ios = shelf.targets.ios!;
	const box = (kind: string, id: string, children: unknown[] = []) => ({ kind, id, children });
	const wide = { root: box('block', 'h0', [box('inline', 'h1')]) };
	const narrow = { root: box('block', 'h0') };
	const plan = {
		version: 'dragon.markless-plan/1',
		variants: [wide, narrow, structuredClone(wide), structuredClone(narrow), structuredClone(wide)],
		assignments: [{ variant: 4 }, { variant: 3 }, { variant: 2 }, { variant: 0 }],
	};
	const planned = { ...shelf, targets: { ios: { ...ios, plan } } };
	const style = nativeAppStyle([{ pattern: '/', exported: planned as unknown as DragonStyleExport }]);
	const files = new Map(nativeAppStyleFiles(style, 'ios', 'app/style.json', 'app/styles').files);
	const written = JSON.parse(new TextDecoder().decode(files.get('app/styles/0.plan.json')!)) as typeof plan;
	expect(written.variants).toEqual([wide, narrow]);
	expect(written.assignments).toEqual([{ variant: 0 }, { variant: 1 }, { variant: 0 }, { variant: 0 }]);
	const route = JSON.parse(new TextDecoder().decode(files.get('app/styles/0.json')!)) as { plan: { inlineBoxes: string[][]; entryVariants: number[] } };
	expect(route.plan.inlineBoxes).toEqual([['h1'], []]);
	expect(route.plan.entryVariants).toEqual([0, 1, 0, 0]);
	expect(written.assignments.map((entry) => written.variants[entry.variant])).toEqual(plan.assignments.map((entry) => plan.variants[entry.variant]));
});

test('the build refuses a factored page whose combinations show an entry laid out from a plan entry its plan has not', () => {
	// Two page entries (plan entries 0 and 1) and a group of one entry (plan entry 2) with one interaction state.
	const route = (statePlanEntry: number) =>
		({
			pattern: '/factored',
			assignments: [{}, {}],
			groups: [{ assignments: [{}], interaction: { levels: [{ states: [0], planAssignments: [statePlanEntry] }] } }],
			plan: { version: 'test', assignments: [{}, {}, {}], groups: [{ first: 2, owned: [], nodes: [] }] },
			product: {
				states: [],
				initial: 0,
				assignments: [
					[0, 0],
					[1, 0],
				],
				next: [],
				rootPaint: 0,
				interaction: { levels: [-1, 0], pool: [{ states: [[-1, 0]] }] },
			},
		}) as unknown as Parameters<typeof checkFactoredPlanEntries>[0];
	expect(() => checkFactoredPlanEntries(route(2))).not.toThrow();
	expect(() => checkFactoredPlanEntries(route(3))).toThrow("/factored: table 1's entry 0 is laid out from plan entry 3, which the plan does not have");
});
