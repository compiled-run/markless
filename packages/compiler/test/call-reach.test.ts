import { expect, test } from 'vitest';
import { analyzeModuleCallReach, linkCallReach, type CallReachResult } from '../src/index.ts';

// Call reach follows a call through every module its import graph evaluates, dependency code included, and reports
// what the reached code reads of the host. A method runs only on an object that exists, so a method is reached by
// its name once its class was constructed or the code that made its object ran.

function reach(files: Record<string, string>, entry: string, exportName: string): CallReachResult {
	return linkCallReach(
		{
			moduleReach: (id) =>
				id in files
					? analyzeModuleCallReach({ filename: id, source: files[id]! })
					: undefined,
			resolve: (specifier, importer) => {
				const base = specifier.startsWith('.')
					? `${importer.slice(0, importer.lastIndexOf('/'))}/${specifier.slice(2)}`
					: `/deps/${specifier}/index.js`;
				return base in files ? base : null;
			},
		},
		entry,
		exportName,
	);
}

const reads = (result: CallReachResult) =>
	result.hostReads
		.map(
			(read) =>
				`${read.kind} ${read.name}${read.atImport ? ' at import' : ''}${read.onlyWhere ? ` where ${read.onlyWhere}` : ''}`,
		)
		.sort();

const geometry = {
	'/deps/shapes/index.js': `
export { Grid } from './grid.js';
export * from './draw.js';
`,
	'/deps/shapes/grid.js': `
class Base {
	constructor() { this.cells = []; }
	scale(k) { return this.cells.map((c) => c * k); }
}
export class Grid extends Base {
	constructor(n) { super(); for (let i = 0; i < n; i++) this.cells.push(Math.sqrt(i)); }
	total() { return this.cells.reduce((a, b) => a + b, 0); }
}
`,
	'/deps/shapes/draw.js': `
export class Surface {
	total() { return document.body.childElementCount; }
	paint() { return Math.sin(1) + 2 ** 3; }
}
export const makeSurface = () => new Surface();
`,
};

test('a pure computation through a dependency reaches no host read, and an unmade class with the same method name is not reached', () => {
	const result = reach(
		{
			...geometry,
			'/app/setup.ts': `import { Grid } from 'shapes';\nexport function sizes(n: number) { return new Grid(n).scale(2).length + new Grid(1).total(); }`,
		},
		'/app/setup.ts',
		'sizes',
	);
	expect(reads(result)).toEqual([]);
	expect(result.unfollowable).toEqual([]);
	expect(result.modules).toEqual([
		'/app/setup.ts',
		'/deps/shapes/index.js',
		'/deps/shapes/grid.js',
		'/deps/shapes/draw.js',
	]);
});

test('the same name on a class the call makes reaches its page read, with the chain that got there', () => {
	const result = reach(
		{
			...geometry,
			'/app/view.ts': `import { makeSurface } from 'shapes';\nexport const measure = () => makeSurface().total();`,
		},
		'/app/view.ts',
		'measure',
	);
	expect(reads(result)).toEqual(['page document.body']);
	expect(result.hostReads[0]!.via.map((step) => step.name)).toEqual([
		'measure',
		'makeSurface',
		'Surface',
		'total',
	]);
	expect(result.engineMath).toBe(0);
	const painted = reach(
		{
			...geometry,
			'/app/paint.ts': `import * as shapes from 'shapes';\nexport const tone = () => new shapes.Surface().paint();`,
		},
		'/app/paint.ts',
		'tone',
	);
	expect(painted.engineMath).toBe(2);
	expect(reads(painted)).toEqual([]);
});

test('reads at import, the clock, randomness and branches that run only where a global exists', () => {
	const result = reach(
		{
			'/app/ids.ts': `export const seed = Math.random();\nexport const mode = typeof document !== 'undefined' ? new URLSearchParams(location.search).get('mode') : null;`,
			'/app/timed.ts': `import { seed } from './ids.ts';
export function run() {
	const t0 = performance.now();
	const fixed = new Date(0).getTime() + Date.UTC(2026, 0, 1);
	return { took: Date.now() - t0, at: new Date(), fixed, seed };
}`,
		},
		'/app/timed.ts',
		'run',
	);
	expect(reads(result)).toEqual([
		'clock Date',
		'clock Date.now',
		'clock performance.now',
		'page location.search at import where document',
		'random Math.random at import',
	]);
});

test('a computed property name reaches every method whose object exists', () => {
	const files = {
		'/app/table.ts': `
const actions = { open() { return window.open('/'); }, close() { return 0; } };
class Idle { open() { return navigator.userAgent; } }
export function act(name: string) { return actions[name](); }`,
	};
	expect(reads(reach(files, '/app/table.ts', 'act'))).toEqual(['page window.open']);
});

test('code the analysis cannot follow is reported, never assumed away', () => {
	const result = reach(
		{
			'/app/odd.ts': `
import { missing } from 'nowhere';
export function odd(source: string, name: string) {
	eval(source);
	const p = new Proxy({}, {});
	Reflect.get(p, name);
	Object.defineProperty(p, name, { get() { return 1; } });
	Object.defineProperty(p, 'plain', { value: 1, enumerable: true });
	const mode = import.meta.env;
	return import(name).then(() => missing);
}`,
		},
		'/app/odd.ts',
		'odd',
	);
	expect(result.unfollowable.map((entry) => entry.reason).sort()).toEqual([
		'code-from-text',
		'dynamic-import',
		'import-meta',
		'property-descriptor',
		'proxy',
		'reflection',
		'unresolved-import',
	]);
	expect(reads(result)).toEqual(['code eval']);
});

test('writes to values that outlive the call are named', () => {
	const result = reach(
		{
			'/app/registry.ts': `
export const PLACED: number[] = [];
export const settings = { quality: 1 };
let count = 0;
export function place(x: number) {
	PLACED.push(x);
	settings.quality = x;
	count++;
	const local: number[] = [];
	local.push(x);
	return count;
}`,
		},
		'/app/registry.ts',
		'place',
	);
	expect(result.moduleWrites.map((write) => `${write.how} ${write.name}`).sort()).toEqual([
		'assign count',
		'method-call PLACED',
		'property settings',
	]);
});

test('a value declared in a function the call runs, and loading never runs, belongs to the call', () => {
	const writes = (source: string, exportName: string) =>
		reach({ '/app/sums.ts': source }, '/app/sums.ts', exportName).moduleWrites.map(
			(write) => `${write.how} ${write.name}`,
		);
	const helpers = `
function sumRows(rows: number[]) { let total = 0; rows.forEach((row) => { total += row; }); return total; }
function tally(words: string[]) { const seen = new Map<string, number>(); for (const w of words) seen.set(w, (seen.get(w) ?? 0) + 1); return () => seen.size; }
export function report(n: number) { return sumRows([n, 2]) + tally(['a', 'b'])(); }
`;
	expect(writes(helpers, 'report')).toEqual([]);
	// A counter made while the module loads keeps its count between calls, and so does one the call also makes.
	const kept = `
function counter() { let n = 0; return () => ++n; }
const next = counter();
const ticks = (() => { let t = 0; return () => ++t; })();
export function bump() { counter()(); return next() + ticks(); }
`;
	expect(writes(kept, 'bump').sort()).toEqual(['assign n', 'assign t']);
});

test('a call that only reads a literal, or runs a function it holds, writes nothing', () => {
	const writes = (source: string) =>
		reach({ '/app/words.ts': source }, '/app/words.ts', 'check').moduleWrites.map(
			(write) => `${write.how} ${write.name}`,
		);
	expect(
		writes(`
const KINDS = ['moss', 'fern', 'reed'];
const STANDING = /^(stand|tall)/i;
const RULES = { min: 2, fit: (n: number) => Math.max(2, n) };
export function check(word: string) {
	return KINDS.includes(word) && KINDS.indexOf(word) < RULES.fit(word.length) && STANDING.test(word) && KINDS.some((k) => k === word);
}
`),
	).toEqual([]);
	expect(
		writes(`
const SEEN = ['moss'];
const EVERY = /moss/g;
const BOX = { n: 0, bump() { this.n++; return this.n; } };
export function check(word: string) { SEEN.push(word); return EVERY.test(word) && BOX.bump() > 0; }
`).sort(),
	).toEqual(['method-call BOX', 'method-call EVERY', 'method-call SEEN']);
});

test('type-only imports are not evaluated, and a missing export is reported', () => {
	const files = {
		'/app/types.ts': `export interface Shape { n: number }\nexport const noisy = document.title;`,
		'/app/use.ts': `import type { Shape } from './types.ts';\nexport const area = (s: Shape) => s.n * s.n;`,
	};
	const result = reach(files, '/app/use.ts', 'area');
	expect(result.modules).toEqual(['/app/use.ts']);
	expect(reads(result)).toEqual([]);
	expect(
		reach(files, '/app/use.ts', 'volume').unfollowable.map(
			(entry) => `${entry.reason} ${entry.detail}`,
		),
	).toEqual(['missing-export volume']);
});

test('a property read by a computed number reaches only members named by a number', () => {
	const files = {
		'/app/sum.ts': `
const tools = { open() { return window.open('/'); } };
class Row { get 0() { return navigator.language; } }
export function sum(values: Float32Array, width: number) {
	let total = 0;
	for (let i = 0; i < values.length; i++) total += values[i] + values[i * width + 1];
	return total;
}
export function first() { const row = new Row(); let k = 0; k += 1; return row[k - 1]; }`,
	};
	expect(reads(reach(files, '/app/sum.ts', 'sum'))).toEqual([]);
	expect(reads(reach(files, '/app/sum.ts', 'first'))).toEqual(['page navigator.language']);
});

test('a module records the values that can change after it loads', () => {
	const facts = analyzeModuleCallReach({
		filename: '/app/state.ts',
		source: `let flag = false;
const LIMIT = 3;
const queue: number[] = [];
const box = { size: 2 };
const handed = { n: 1 };
export const config = { scale: 1 };
export class Count { static n = 0; static add() { Count.n++; } }
export function set() { flag = true; }
export function add(n: number) { queue.push(n); }
export function big() { return box.size > LIMIT; }
export function share() { return handed; }
`,
	});
	expect(facts.changing).toEqual(['Count', 'flag', 'handed', 'queue']);
	expect(facts.changingExports).toEqual(['Count']);
	// An exported literal the module neither writes into after load nor hands on changes only if an importer does.
	expect(facts.plainExports).toEqual({ config: { local: 'config', shape: { scale: 0 } } });
});

test('a literal changes after load only if code writes into it from a function or hands on more than a primitive', () => {
	const facts = analyzeModuleCallReach({
		filename: '/app/rules.ts',
		source: `export const WATER = { creek: 22_000, half: (area: number) => Math.min(6, area / 1e4), bank: [3, 4] as const };
export const SLOPE = Object.freeze({ climb: 38, easy: 15 });
const TABLE: number[] = [];
for (let i = 0; i < 4; i++) TABLE.push(i * i);
export const NAMES = ['moss', 'fern'];
export const KEPT = { list: [1] };
export const SHARED = { size: 2 };
export const TUNED = { gain: 1 };
export function depth(half: number) { return WATER.half(half) + Math.max(WATER.bank[0], SLOPE.climb); }
export function squares(i: number) { return TABLE[i]; }
export function names() { return NAMES.map((name) => name.toUpperCase()); }
export function keep(list: number[]) { return KEPT.list; }
export function share(f: (box: object) => void) { f(SHARED); }
export function tune() { TUNED.gain = 2; }
`,
	});
	// TABLE holds what its module pushed while loading, so handing out an element may hand out more than a primitive.
	expect(facts.changing).toEqual(['KEPT', 'SHARED', 'TABLE', 'TUNED']);
	expect(Object.keys(facts.plainExports ?? {})).toEqual(['WATER', 'SLOPE', 'NAMES']);
	expect(facts.plainExports?.WATER?.shape).toEqual({
		creek: 0,
		half: 'f',
		bank: { 0: 0, 1: 0, length: 0 },
	});
});

test("an importer's writes into what it imports, through aliases, destructuring and namespaces, are its import uses", () => {
	const facts = analyzeModuleCallReach({
		filename: '/app/use.ts',
		source: `import { WATER, SLOPE as slope } from './rules.ts';
import * as rules from './rules.ts';
import table from './table.json';
const w = WATER;
w.creek = 1;
export function grow() { const { bank } = slope; bank.push(2); }
export function read(pick: (...x: number[]) => number) { return pick(WATER.creek, rules.NAMES.length); }
export function widest() { return Math.max(WATER.creek, ...rules.SIZES); }
export function hand(f: (x: unknown) => void) { f(rules.KEPT.list); f(table.rows[0]); }
export function call() { return WATER.half(4); }
export function load(name: string) { return import(name); }
`,
	});
	const uses = (facts.importUses ?? []).map(
		(use) => `${use.how} ${use.name}${use.path.map((key) => `.${key}`).join('')}${use.exact ? '' : ' (at or below)'}`,
	);
	expect(uses.sort()).toEqual([
		'call WATER.half',
		'escape KEPT.list',
		'escape NAMES.length',
		'escape NAMES.length (at or below)',
		'escape WATER.creek',
		'escape WATER.creek (at or below)',
		'escape default.rows.0',
		'write SLOPE.bank',
		'write WATER.creek',
	]);
	expect(facts.opaqueImports).toHaveLength(1);
});

test('a glob of literal paths hands out those modules; a raw one none; a wildcard may reach any', () => {
	const facts = (source: string) => analyzeModuleCallReach({ filename: '/app/load.ts', source });
	const named = facts(`export const grounds = import.meta.glob('../scenes/ground.ts');\nexport const text = import.meta.glob(['./a.ts'], { query: '?raw', import: 'default' });\n`);
	expect(named.importUses?.map((use) => `${use.how} ${named.imports[use.import]!.specifier} ${use.name}`)).toEqual([
		'escape ../scenes/ground.ts *',
	]);
	expect(named.opaqueImports).toBeUndefined();
	expect(facts(`export const all = import.meta.glob('./*.ts');\n`).opaqueImports).toHaveLength(1);
});

test('a computed key reads one element of a table, so handing on an element of a table of numbers keeps it', () => {
	const facts = analyzeModuleCallReach({
		filename: '/app/noise.ts',
		source: `const HJ = [0, 1, -1, 2];
const BOUNDS: Record<string, [number, number]> = { gorge: [1, 2], ledge: [3, 4] };
const ROWS = [{ x: 1 }, { x: 2 }];
export function step(i: number, name: string) { return Math.max(HJ[i & 3], BOUNDS[name][1]); }
export function row(i: number) { return ROWS[i]; }
`,
	});
	expect(facts.changing).toEqual(['ROWS']);
});

test('a typed array filled while its module loads holds numbers; one written by a function changes', () => {
	const facts = analyzeModuleCallReach({
		filename: '/app/noise.ts',
		source: `const GRAD = new Float32Array(256);
for (let i = 0; i < 256; i++) GRAD[i] = Math.cos(i);
const SEEN = new Uint8Array(8);
export function gradient(i: number) { return Math.abs(GRAD[i & 255]); }
export function mark(i: number) { SEEN[i] = 1; return SEEN[0]; }
`,
	});
	expect(facts.changing).toEqual(['SEEN']);
});

test('a read of an exported literal is refused only where some module of the app writes into it', () => {
	const files = {
		'/app/rules.ts': `export const WATER = { creek: 22_000 };
export function creekArea() { return WATER.creek; }
`,
		'/app/survey.ts': `import { WATER } from './rules.ts';
export function survey() { return WATER.creek * 2; }
`,
	};
	const linked = (exportWriter?: Parameters<typeof linkCallReach>[0]['exportWriter']) =>
		[
			linkCallReach(
				{
					moduleReach: (id) => (id in files ? analyzeModuleCallReach({ filename: id, source: files[id as keyof typeof files] }) : undefined),
					resolve: (specifier) => (specifier === './rules.ts' ? '/app/rules.ts' : null),
					...(exportWriter ? { exportWriter } : {}),
				},
				'/app/survey.ts',
				'survey',
			),
			linkCallReach(
				{
					moduleReach: (id) => (id in files ? analyzeModuleCallReach({ filename: id, source: files[id as keyof typeof files] }) : undefined),
					resolve: () => null,
					...(exportWriter ? { exportWriter } : {}),
				},
				'/app/rules.ts',
				'creekArea',
			),
		].map((result) => result.changingReads.map((read) => `${read.name}${read.writer ? ` by ${read.writer.module}@${read.writer.offset}` : ''}`));
	expect(linked()).toEqual([['WATER'], ['WATER']]);
	expect(linked(() => null)).toEqual([[], []]);
	expect(linked(() => ({ module: '/app/tune.ts', offset: 40, how: 'write' }))).toEqual([
		['WATER by /app/tune.ts@40'],
		['WATER by /app/tune.ts@40'],
	]);
});

test('a literal handed to an imported function is as fixed as that function leaves it', () => {
	const files: Record<string, string> = {
		'/app/seat.ts': `export function settle(b: number[], x: number) { return b[0] + b[3] * x; }
export function widen(b: number[]) { b[0] -= 1; return b[0]; }
export function keep(b: number[]) { return b; }
export { settle as seat };
`,
		'/app/rocks.ts': `import { keep, seat, widen } from './seat.ts';
const BOUNDS = { cliff: [-8, -2, -6, 7, 3, 0] };
const SPARE = { cliff: [-1, 0, -1, 1, 1, 1] };
const KEPT = { cliff: [0, 0, 0, 1, 1, 1] };
export function place(x: number) { return seat(BOUNDS.cliff, x); }
export function stretch() { return widen(SPARE.cliff); }
export function held() { return keep(KEPT.cliff)[0]; }
`,
	};
	const facts = (id: string) => analyzeModuleCallReach({ filename: id, source: files[id]! });
	expect(facts('/app/rocks.ts').changing).toEqual([]);
	const reads = (name: string) =>
		linkCallReach(
			{
				moduleReach: (id) => (id in files ? facts(id) : undefined),
				resolve: (specifier) => (specifier === './seat.ts' ? '/app/seat.ts' : null),
				exportWriter: () => null,
			},
			'/app/rocks.ts',
			name,
		).changingReads.map((read) => `${read.name}${read.writer ? ` by ${read.writer.how}` : ''}`);
	expect(reads('place')).toEqual([]);
	expect(reads('stretch')).toEqual(['SPARE by escape']);
	expect(reads('held')).toEqual(['KEPT by escape']);
});

test('a value computed while its module loads from other module values is as fixed as they are', () => {
	const files: Record<string, string> = {
		'/app/channel.ts': `export const BED = { sub: 8, depth: 0.2 };
export const BED_N = BED.sub + 1, BED_NN = BED_N * BED_N;
export const SEAT = { x: BED.depth * Math.cos(0.5), side: \`\${BED.sub}-a\` };
export function cells() { return BED_NN + SEAT.x; }
`,
		'/app/grid.ts': `import { BED, BED_N } from './channel.ts';
export const WIDE = BED.sub * 2;
export function grid() { return BED_N * 2 + WIDE; }
`,
		'/app/pace.ts': `export const PACE = { step: 1 };
export const STRIDE = PACE.step * 2;
export const RANDOM_STEP = Math.random() * 2;
export function speed() { PACE.step = 3; return STRIDE + RANDOM_STEP; }
`,
	};
	const facts = (id: string) => analyzeModuleCallReach({ filename: id, source: files[id]! });
	expect(facts('/app/channel.ts').fixedFrom).toEqual({
		BED_N: [{ local: 'BED' }],
		BED_NN: [{ local: 'BED_N' }],
		SEAT: [{ local: 'BED' }],
	});
	expect(facts('/app/grid.ts').fixedFrom).toEqual({ WIDE: [{ import: 0, name: 'BED' }] });
	// Fixed once loaded; what it was given while loading is the runs' to check, as for any random read the call reaches.
	expect(facts('/app/pace.ts').changing).toEqual(['PACE', 'STRIDE']);
	const reads = (module: string, name: string, writes: string | null) =>
		linkCallReach(
			{
				moduleReach: (id) => (id in files ? facts(id) : undefined),
				resolve: (specifier) => (specifier === './channel.ts' ? '/app/channel.ts' : null),
				exportWriter: (_module, exportName) =>
					exportName === writes ? { module: '/app/tune.ts', offset: 7, how: 'write' } : null,
			},
			module,
			name,
		).changingReads.map((read) => `${read.name}${read.writer ? ` by ${read.writer.module}@${read.writer.offset}` : ''}`);
	expect(reads('/app/channel.ts', 'cells', null)).toEqual([]);
	expect(reads('/app/grid.ts', 'grid', null)).toEqual([]);
	expect(reads('/app/channel.ts', 'cells', 'BED')).toEqual(['BED_NN by /app/tune.ts@7', 'SEAT by /app/tune.ts@7']);
	expect(reads('/app/grid.ts', 'grid', 'BED')).toEqual(['WIDE by /app/tune.ts@7', 'BED_N by /app/tune.ts@7']);
	expect(reads('/app/pace.ts', 'speed', null)).toEqual(['PACE', 'STRIDE']);
	const pace = linkCallReach({ moduleReach: (id) => (id in files ? facts(id) : undefined), resolve: () => null }, '/app/pace.ts', 'speed');
	expect(pace.hostReads.map((read) => `${read.name} ${read.atImport}`)).toEqual(['Math.random true']);
});

test('a value is fixed once its module has loaded when everything that writes it runs only while modules load', () => {
	const files: Record<string, string> = {
		'/app/place.ts': `export function at(x: number) { return { x, r: 2 }; }\n`,
		'/app/layout.ts': `import { at } from './place.ts';
const HOME = [-4, 2];
const pad = (r: number) => ({ x: HOME[0], r });
export const PLAN = { home: HOME, pads: [pad(3), at(4)] };
export const BOUNDS: Record<string, number[]> = { a: [0, 1] };
const EXTRA: Record<string, number[]> = { b: [2, 3] };
Object.assign(BOUNDS, EXTRA);
for (const [key, value] of Object.entries(EXTRA)) BOUNDS[\`\${key}2\`] = value;
const LATER = { n: [1] };
const KEPT = { n: [1] };
export const SHELF = { kept: KEPT };
export function grow() { LATER.n.push(2); }
export function shelve() { SHELF.kept.n.push(1); }
export function read() { return PLAN.home[0] + PLAN.pads[1].r + BOUNDS.b2[1] + LATER.n[0] + KEPT.n[0]; }
`,
	};
	const facts = (id: string) => analyzeModuleCallReach({ filename: id, source: files[id]! });
	expect(facts('/app/layout.ts').changing).toEqual(['KEPT', 'LATER', 'SHELF']);
	expect(facts('/app/layout.ts').fixedFrom?.HOME).toEqual([{ held: true, local: 'PLAN', shaped: true, inside: true }]);
	const result = linkCallReach(
		{
			moduleReach: (id) => (id in files ? facts(id) : undefined),
			resolve: (specifier) => (specifier === './place.ts' ? '/app/place.ts' : null),
			exportWriter: () => null,
		},
		'/app/layout.ts',
		'read',
	);
	expect(result.changingReads.map((read) => read.name)).toEqual(['LATER', 'KEPT']);
	expect(result.moduleWrites).toEqual([]);
});

test("another module's writes while it loads count only when the build loads it first, in the page's order", () => {
	const files: Record<string, string> = {
		'/app/table.ts': `export const T: Record<string, number[]> = { a: [1] };\nexport function get(key: string) { return T[key]![0]! + 1; }\n`,
		'/app/one.ts': `import { T } from './table.ts';\nT.b = [2];\n`,
		'/app/two.ts': `import { T } from './table.ts';\nimport './one.ts';\nT.c = [3];\n`,
		'/app/four.ts': `import { T } from './table.ts';\nT.d = [4];\n`,
		'/app/look.ts': `import './two.ts';\nimport './four.ts';\nimport { get } from './table.ts';\nexport function look(key: string) { return get(key); }\n`,
	};
	const facts = (id: string) => analyzeModuleCallReach({ filename: id, source: files[id]! });
	expect(facts('/app/one.ts').importUses?.map((use) => `${use.how} ${use.atLoad}`)).toEqual(['write true']);
	const reads = (...modules: string[]) =>
		linkCallReach(
			{
				moduleReach: (id) => (id in files ? facts(id) : undefined),
				resolve: (specifier) => `/app/${specifier.slice(2)}`,
				exportWriter: () => ({
					module: modules[0]!,
					offset: 0,
					how: 'write',
					atLoad: modules.map((module) => ({ module, offset: 9 })),
				}),
			},
			'/app/look.ts',
			'look',
		).changingReads.map((read) => `${read.name}${read.writer ? ` by ${read.writer.module} ${read.writer.how}` : ''}`);
	expect(reads('/app/one.ts', '/app/two.ts')).toEqual([]);
	expect(reads('/app/one.ts', '/app/three.ts')).toEqual(['T by /app/three.ts load-outside']);
	expect(reads('/app/one.ts', '/app/four.ts')).toEqual(['T by /app/four.ts load-order']);
	// What the module's own code hands on was judged from the literal, which a write while loading may have changed.
	files['/app/table.ts'] = files['/app/table.ts']!.replace('[0]! + 1', '[0]');
	expect(reads('/app/one.ts', '/app/two.ts')).toEqual(['T by /app/one.ts write']);
	// A value computed from it while another module loads must come after its writers in every order.
	files['/app/table.ts'] = files['/app/table.ts']!.replace('return T[key]![0];', 'return T[key]![0]! + 1;');
	files['/app/first.ts'] = `import { T } from './table.ts';\nexport const FIRST = T.a![0]! + 1;\n`;
	files['/app/look.ts'] = `import './two.ts';\nimport { FIRST } from './first.ts';\nexport function look() { return FIRST; }\n`;
	expect(reads('/app/two.ts')).toEqual(['FIRST by /app/two.ts load-order']);
	files['/app/first.ts'] = `import './two.ts';\n${files['/app/first.ts']}`;
	expect(reads('/app/two.ts')).toEqual([]);
});

test("a value handed to the module's own functions is followed through them, and what they return to where they are called", () => {
	const source = `const GORGE: Record<string, number[]> = { a: [0, 1, 2, 3] };
const boundsOf = (node: string) => GORGE[node];
function footprint(b: number[]) { return [b[0], b[3]]; }
function seat(b: number[]) { const g = footprint(b); return Math.min(...g); }
export function width(node: string) { const b = boundsOf(node); return b ? b[3] - b[0] + seat(b) : 0; }
const OPEN: Record<string, number[]> = { a: [1] };
const openOf = (node: string) => OPEN[node];
export const lend = openOf;
`;
	expect(analyzeModuleCallReach({ filename: '/app/rocks.ts', source }).changing).toEqual(['OPEN', 'lend']);
});

test('values go where built-ins and destructuring put them: a deep copy keeps nothing, entries made into an object are held by it', () => {
	const source = (course: string) => `const POOLS = [[1, 2], [3, 4]];
const COURSES = { a: { node: 'n', y: [1, 2] } };
export const COURSE_OF = Object.fromEntries(Object.entries(COURSES).map(([from, c]) => [c.node, { from, y: c.y }]));
const LOOKS = { a: { tint: [1, 2] } };
export const look = (id: 'a') => structuredClone(LOOKS[id]);
const SPOT = { x: 1, z: 2 };
const doubled = (p: { x: number; z: number }) => [p.x * 2, p.z];
export function marks(add: (m: unknown) => void) {
	for (const [x, z] of POOLS) add({ x, z });
	add(doubled(SPOT));
}
${course}`;
	const changing = (course: string) => analyzeModuleCallReach({ filename: '/app/marks.ts', source: source(course) }).changing;
	expect(changing('')).toEqual([]);
	expect(changing('export function course(add: (m: unknown) => void) { add(COURSE_OF.n); }\n')).toEqual(['COURSES', 'COURSE_OF']);
});

test('a spread copy holds the members of what it copies: setting its own keys changes nothing, handing it on hands on those members', () => {
	const source = (use: string) => `const SWING = { x: 1, z: 2, turn: 0 };
const ROPE = { knots: [1, 2] };
export const SPOTS = [{ name: 'swing', ...SWING, sink: 0.1 }];
export function place(keep: (x: unknown) => void) {
	const seat = { ...SWING, y: 1 };
	seat.x = 4;
	keep(seat);
	for (const spot of SPOTS) keep(spot);
	${use}
}
`;
	const changing = (use: string) => analyzeModuleCallReach({ filename: '/app/spots.ts', source: source(use) }).changing;
	expect(changing('')).toEqual(['SPOTS']);
	expect(changing('const copy = { ...ROPE }; copy.knots = [];')).toEqual(['SPOTS']);
	expect(changing('const copy = { ...ROPE }; copy.knots.push(3);')).toEqual(['ROPE', 'SPOTS']);
	expect(changing('keep({ ...ROPE });')).toEqual(['ROPE', 'SPOTS']);
});

test('a module imported by name later hands on only the names it takes', () => {
	const uses = (body: string) =>
		(
			analyzeModuleCallReach({
				filename: '/app/later.ts',
				source: `export async function later(keep: (x: unknown) => void) { const { WATER } = await import('./rules.ts'); ${body} }\n`,
			}).importUses ?? []
		).map((use) => `${use.how} ${use.name}`);
	expect(uses('return WATER.creek + 1;')).toEqual([]);
	expect(uses('keep(WATER);')).toEqual(['escape WATER']);
});

test('work sites are where a run counts work: function bodies after their directives, loop bodies and allocations', () => {
	const source = `function f() { 'use strict'; for (const x of [1]) g(x); }\nconst g = (x: number) => ({ x }) as const;\nwhile (g(1)) { new new Map()(); }\n`;
	const sites = analyzeModuleCallReach({ filename: '/app/sites.ts', source }).workSites.map((site) =>
		'at' in site
			? `at ${JSON.stringify(source.slice(site.at - 1, site.at + 1))}`
			: `${site.statement ? 'statement' : 'expression'} ${source.slice(site.start, site.end)}`,
	);
	expect(sites).toEqual([
		'at "; "',
		'statement g(x);',
		'expression [1]',
		'expression ({ x }) as const',
		'expression ({ x }) as const',
		'at "{ "',
		'expression new new Map()()',
	]);
});

test('imports other code of the reached modules also uses: their top level, or functions the call does not reach', () => {
	const result = reach(
		{
			'/app/title.js': `export default { name: 'Tallies' };`,
			'/app/labels.js': `export default ['alpha', 'beta'];`,
			'/app/sizes.js': `export default [1, 2, 3];`,
			'/app/words.js': [
				`import title from './title.js';`,
				`import labels from './labels.js';`,
				`import sizes from './sizes.js';`,
				'const TITLE = title.name;',
				'export function first() { return [labels[0], sizes.length]; }',
				'export function loud() { return labels.map((label) => label + TITLE); }',
			].join('\n'),
		},
		'/app/words.js',
		'first',
	);
	expect(result.modules).toEqual(['/app/words.js', '/app/title.js', '/app/labels.js', '/app/sizes.js']);
	expect(result.sharedImports).toEqual(['/app/title.js', '/app/labels.js']);
});

test('a name that walks down a literal holds something below it, whose path is no longer known', () => {
	const facts = analyzeModuleCallReach({
		filename: '/app/tree.ts',
		source: `const TREE = { next: { next: { next: null, size: 3 }, size: 2 }, size: 1 };
export function walk(keep: (node: object) => void) { let node: any = TREE; while (node.next) node = node.next; keep(node); }
export function total() { let node: any = TREE; let sum = 0; while (node) { sum += node.size; node = node.next; } return sum; }
`,
	});
	expect(facts.changing).toEqual(['TREE']);
});

test('the compiler reaches the held-use walk only through call reach, so apps that bundle the compiler do not carry it', async () => {
	const { readFileSync } = await import('node:fs');
	const { dirname, resolve } = await import('node:path');
	const { fileURLToPath } = await import('node:url');
	const source = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
	const reached = (entry: string): Set<string> => {
		const seen = new Set<string>();
		const pending = [resolve(source, entry)];
		while (pending.length > 0) {
			const file = pending.pop()!;
			if (seen.has(file)) continue;
			seen.add(file);
			const facts = analyzeModuleCallReach({ filename: file, source: readFileSync(file, 'utf8') });
			for (const { specifier } of facts.imports)
				if (specifier.startsWith('.') && specifier.endsWith('.ts')) pending.push(resolve(dirname(file), specifier));
		}
		return seen;
	};
	const held = resolve(source, 'passes/semantic-graph/held-uses.ts');
	expect(reached('passes/semantic-graph/parameter-writes.ts').has(held)).toBe(false);
	expect(reached('passes/semantic-graph/call-reach-module.ts').has(held)).toBe(true);
});

test('a copy of a primitive, keys a platform reader makes and a filter\'s test hand on nothing of a literal', () => {
	const facts = analyzeModuleCallReach({
		filename: '/app/layer.ts',
		source: `const KEEP: Record<string, number> = { camp: 26, view: 14 };
const CLIFF = { a: { top: 4 }, b: { top: 9 } };
const SQ2 = Math.SQRT2;
const DD = [1, SQ2, 1, SQ2];
const SLOPE = { range: [30, 50] };
const LINKED = { node: { next: null as object | null } };
const CRAGS: Record<string, { face: number }> = { north: { face: 2 } };
export function keep(ids: string[]) {
	const out = [{ r: KEEP.camp }];
	for (const id of ids) out.push({ r: KEEP[id] ?? 15 });
	const names = Object.keys(CLIFF).sort();
	const holder = { low: SLOPE.range[0] };
	holder.low = 1;
	const eased = [0];
	const ease = (a: number, b: number) => Math.min(a, b);
	let v = ease(SLOPE.range[0], SLOPE.range[1]);
	eased[0] = v;
	const crags = ids.filter((id) => CRAGS[id]);
	return [out, names, DD[1], holder, eased, crags];
}
const PICKED: Record<string, { face: number }> = { north: { face: 2 } };
export function pick(ids: string[]) {
	return ids.map((id) => PICKED[id]);
}
export function link() {
	const values = Object.values(LINKED);
	values[0]!.next = {};
}
`,
	});
	expect(facts.changing).toEqual(['LINKED', 'PICKED']);
});
