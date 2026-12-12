import { expect, test } from 'vitest';
import {
	analyzeModuleCallReach,
	linkCallReach,
	type CallReachOptions,
	type CallReachResult,
} from '../src/index.ts';

// Call reach follows a call through every module its import graph evaluates, dependency code included, and reports
// what the reached code reads of the host. A method runs only on an object that exists, so a method is reached by
// its name once its class was constructed or the code that made its object ran.

function reach(
	files: Record<string, string>,
	entry: string,
	exportName: string | string[],
	options?: CallReachOptions,
): CallReachResult {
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
		options,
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
	expect(facts.changing).toEqual(['Count', 'config', 'flag', 'handed', 'queue']);
	expect(facts.changingExports).toEqual(['Count', 'config']);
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
const panels = {
	'/app/open.ts': `
export async function openPanel() {
	const { summary } = await import('./traffic.ts');
	return summary();
}
export function later() { return import('./unused.ts'); }`,
	'/app/traffic.ts': `
const chart = import('./chart.ts');
export async function summary() { return (await chart).draw(); }`,
	'/app/chart.ts': `export function draw() { return 1; }`,
	'/app/unused.ts': `export {};`,
};

const loads = (result: CallReachResult) =>
	result.dynamicImports.map(
		(site) =>
			`${site.module} -> ${site.target}${site.awaited ? ' awaited' : ''} reads ${site.reads?.join(',') ?? '*'}`,
	);

test('an import() the call runs is listed with the module it loads; boundary mode stops there', () => {
	const boundary = { dynamicImports: 'boundary' } as const;
	expect(loads(reach(panels, '/app/open.ts', 'openPanel', boundary))).toEqual([
		'/app/open.ts -> /app/traffic.ts awaited reads summary',
	]);
	expect(reach(panels, '/app/open.ts', 'openPanel', boundary).modules).toEqual(['/app/open.ts']);
	expect(loads(reach(panels, '/app/open.ts', 'openPanel'))).toEqual([
		'/app/open.ts -> /app/traffic.ts awaited reads summary',
		'/app/traffic.ts -> /app/chart.ts reads *',
	]);
	expect(loads(reach(panels, '/app/open.ts', ['openPanel', 'later'], boundary))).toEqual([
		'/app/open.ts -> /app/traffic.ts awaited reads summary',
		'/app/open.ts -> /app/unused.ts reads *',
	]);
});

const timing = {
	'/app/step.ts': `
import { table } from './table.ts';
declare const button: { addEventListener(type: string, run: () => unknown): void };
export async function start(name: string) {
	await import('./now.ts');
	import('./then.ts').then(() => import('./chained.ts'));
	(async () => { await import('./in-place.ts'); })();
	button.addEventListener('click', () => import('./on-click.ts'));
	setTimeout(handOn, 0);
	table[name]();
	table.named();
}
function handOn() { return import('./handed.ts'); }`,
	'/app/table.ts': `export const table = { named: () => import('./named.ts'), other: () => import('./other.ts') };`,
};

const timed = (result: CallReachResult) =>
	result.dynamicImports
		.map(
			(site) =>
				`${site.specifier}${site.later ? ' later' : ''}${site.throughComputedName ? ' through a computed name' : ''}`,
		)
		.sort();

test("an import() the call's own run reaches is plain; one in code handed on is later; one behind a computed name says so", () => {
	expect(timed(reach(timing, '/app/step.ts', 'start', { dynamicImports: 'boundary' }))).toEqual([
		'./chained.ts',
		'./handed.ts later',
		'./in-place.ts',
		'./named.ts',
		'./now.ts',
		'./on-click.ts later',
		'./other.ts through a computed name',
		'./then.ts',
	]);
});

test.each([
	['await import("./q.ts");', { awaited: true, reads: [] }],
	[
		'const { settled, mark } = await import("./q.ts"); await settled; mark();',
		{ awaited: true, reads: ['mark', 'settled'], awaitedReads: ['settled'] },
	],
	[
		'const q = await import("./q.ts"); await Promise.all([q.settled, other()]); q.draw();',
		{ awaited: true, reads: ['draw', 'settled'], awaitedReads: ['settled'] },
	],
	[
		'const q = await import("./q.ts"); other().then(() => q?.settled);',
		{ awaited: true, reads: ['settled'], awaitedReads: ['settled'] },
	],
	['import("./q.ts").then(({ draw }) => draw());', { awaited: true, reads: ['draw'] }],
	['const { draw } = await (other(), import("./q.ts")); draw();', { awaited: true, reads: ['draw'] }],
	['const q = await import("./q.ts"); keep(q);', { awaited: true }],
	['void import("./q.ts");', undefined],
	['return import("./q.ts");', undefined],
])('how the loaded module is used: %s', (body, use) => {
	const facts = analyzeModuleCallReach({
		filename: '/app/p.ts',
		source: `declare function other(): Promise<void>;\ndeclare function keep(v: unknown): void;\nexport async function start() { ${body} }`,
	});
	const record = facts.imports.find((entry) => entry.dynamic);
	expect(record?.specifier).toBe('./q.ts');
	expect(record?.use).toEqual(use);
	expect(record?.offset).toBeGreaterThan(0);
});
