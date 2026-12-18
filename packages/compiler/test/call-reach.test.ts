import { expect, test } from 'vitest';
import { analyzeModuleCallReach, builtinModuleReadKind, linkCallReach, type CallReachResult } from '../src/index.ts';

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

test('a table of literals only searched or copied by its own methods never changes', () => {
	const changing = (source: string) => analyzeModuleCallReach({ filename: '/app/codes.ts', source }).changing;
	expect(
		changing(`const busy = ['55P03', '57014'];
const words = ['stop', 'end'];
export const isBusy = (code: string) => busy.includes(code) || busy.indexOf(code) > 0;
export const list = () => words.join(', ') + words.slice(1).at(0);`),
	).toEqual([]);
	expect(changing(`const busy = ['55P03']; export const add = (code: string) => busy.push(code);`)).toEqual(['busy']);
	expect(changing(`const busy = ['55P03']; export const each = (f) => busy.forEach(f);`)).toEqual(['busy']);
	expect(changing(`const rows = [{ n: 1 }]; export const has = (row) => rows.includes(row);`)).toEqual(['rows']);
});

test('a class extending a built-in error class keeps to the process', () => {
	const unfollowable = (source: string) =>
		analyzeModuleCallReach({ filename: '/app/errors.ts', source }).units.flatMap((unit) => unit.unfollowable.map((site) => site.reason));
	expect(unfollowable('export class NotFound extends Error {}\nexport class Bad extends TypeError {}')).toEqual([]);
	expect(unfollowable('export class Widget extends HTMLElement {}')).toEqual(['reflection']);
	expect(unfollowable('export class Odd extends globalThis.Error {}')).toEqual(['reflection']);
});

test('an imported class only tested with instanceof is handed to the engine, not called', () => {
	const uses = (source: string) =>
		analyzeModuleCallReach({ filename: '/app/failures.ts', source }).units.flatMap((unit) =>
			unit.uses.filter((use) => 'import' in use.target).map((use) => ({ ...use, target: undefined })),
		);
	expect(uses(`import { DriverError as E } from 'driver';\nexport const isDriver = (e: unknown) => e instanceof (E);`)).toEqual([
		{ how: 'escape', instanceOf: true, target: undefined },
	]);
	expect(uses(`import { DriverError } from 'driver';\nexport const wrap = (e) => new DriverError(e);\nexport const keep = () => DriverError;`)).toEqual([
		{ how: 'construct', target: undefined },
		{ how: 'escape', target: undefined },
	]);
	expect(uses(`import * as driver from 'driver';\nexport const is = (e) => driver instanceof e;`)).toEqual([
		{ how: 'escape', target: undefined },
	]);
});

test('a Node built-in module that only computes keeps to the process; one that reaches the host does not', () => {
	expect(builtinModuleReadKind('node:crypto')).toBe('random');
	expect(builtinModuleReadKind('crypto')).toBe('random');
	expect(builtinModuleReadKind('node:buffer')).toBeNull();
	expect(builtinModuleReadKind('node:path/posix')).toBeNull();
	expect(builtinModuleReadKind('node:fs')).toBeUndefined();
	expect(builtinModuleReadKind('node:net')).toBeUndefined();
	expect(builtinModuleReadKind('node:async_hooks')).toBeUndefined();
	expect(builtinModuleReadKind('postgres')).toBeUndefined();
});

test('a module that names the global object can share values with modules it never imports', () => {
	const facts = (source: string) => analyzeModuleCallReach({ filename: '/app/shared.ts', source });
	expect(facts('const store = (globalThis.store ??= new Map()); export const get = (k) => store.get(k);').usesGlobalObject).toBe(true);
	expect(facts('export function read() { return self["cache"]; }').usesGlobalObject).toBe(true);
	expect(facts('export const ok = typeof globalThis !== "undefined";').usesGlobalObject).toBeUndefined();
	expect(facts('const globalThis = {}; export const x = globalThis;').usesGlobalObject).toBeUndefined();
	expect(facts('export const now = () => Date.now();').usesGlobalObject).toBeUndefined();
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

test('a branch the client build drops on an import.meta.env value is not reached, and its imports are not followed', () => {
	const files = {
		'/app/load.ts': `export async function load() {
	if (import.meta.env.SSR) {
		const { count } = await import('./server.ts');
		return count();
	}
	return (await fetch('/api/count')).json();
}
export const viaTernary = () => (!import.meta.env.SSR ? fetch('/api/count') : import('./server.ts'));
export function onEveryBuild() {
	if (import.meta.env.MISSING_FROM_THE_BUILD) return import('./server.ts');
	return null;
}`,
		'/app/server.ts': `import { hostname } from 'node:os';\nexport const count = () => hostname().length;`,
	};
	for (const name of ['load', 'viaTernary']) {
		const result = reach(files, '/app/load.ts', name);
		expect(result.modules).toEqual(['/app/load.ts']);
		expect(result.unfollowable.map((entry) => entry.reason)).toEqual(['import-meta']);
		expect(reads(result)).toEqual(['network fetch']);
	}
	expect(reach(files, '/app/load.ts', 'onEveryBuild').modules).toEqual([
		'/app/load.ts',
		'/app/server.ts',
	]);
});
