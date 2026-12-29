import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import type { SemanticGraphInput } from '../src/artifacts.ts';

async function compilePage(
	factory: string,
	shown = '{a.count}',
	importedFunctionWrites?: SemanticGraphInput['importedFunctionWrites'],
) {
	const compile = (file: string, source: string, importedModuleInterfaces = {}) =>
		compileTsrxModule({
			id: `/app/${file}`,
			moduleId: `/app/${file}`,
			filename: `/app/${file}`,
			source,
			symbols: [],
			importedModuleInterfaces,
			...(importedFunctionWrites ? { importedFunctionWrites } : {}),
		});
	const box = await compile(
		'box.tsui',
		`import { computed, shared, state } from '@markless/core';
import { LIMIT, stop } from './limits.ts';
function log(value: number) { console.log(value); }
export const box = shared(() => { ${factory} });
`,
	);
	const page = await compile(
		'page.tsui',
		`import { box } from './box.tsui';
function Mark({ on }: { on: boolean }) @{ <i>{on ? 'yes' : 'no'}</i> }
export default function Page() @{
	const a = box();
	<main><b>${shown}</b><button onClick={() => { a.go(); }}>go</button></main>
}
`,
		{ './box.tsui': box.moduleGraphInterface },
	);
	const refused = [box, page].flatMap((module) =>
		collectTsrxModuleDiagnostics(module).filter(({ severity }) => severity === 'error'),
	);
	const errors = refused.map(({ code }) => code);
	const sources = (kind: string) =>
		page.symbolModules.modules.filter((module) => module.kind === kind).map(({ source }) => source);
	return { errors, refused, asked: box.semanticGraph.importedFunctionWriteRequests, handler: sources('event-handler').join('\n'), derived: sources('sync-computed-derive').join('\n') };
}

const COUNT = 'shared:/app/box.tsui#box/state:count';

test.each([
	['a returned local function', 'let count = state(1); const go = () => { count++; }; return { count, go };'],
	['a method that calls local functions', 'let count = state(1); const by = 2; function add(n: number) { count += n; } const twice = () => add(by); return { count, go() { twice(); } };'],
	['a method written as an arrow with no block', 'let count = state(1); return { count, go: () => count++ };'],
	['a returned local object', 'let count = state(1); const api = { count, go() { count++; } }; return api;'],
	['a getter', 'let count = state(1); return { get count() { return count; }, go() { count++; } };'],
])('%s changes the state it names', async (_, factory) => {
	const page = await compilePage(factory);
	expect(page.errors).toEqual([]);
	expect(page.handler).toContain(`graphNodeId: "${COUNT}"`);
	expect(page.handler).not.toMatch(/\bcount\b(?!")/);
});

test.each([
	['a getter over state', 'return { get count() { return count * 2; }, go() { count++; } };'],
	['an expression over state', 'return { count: count * 2, go() { count++; } };'],
	['a getter that uses a local function', 'const twice = (n: number) => n * 2; return { get count() { return twice(count); }, go() { count++; } };'],
])('%s is worked out again when the state changes', async (_, returned) => {
	const page = await compilePage(`let count = state(1); ${returned}`);
	expect(page.errors).toEqual([]);
	expect(page.derived).toContain(`context.graph.read("${COUNT}")`);
	expect(page.handler).toContain(`graphNodeId: "${COUNT}"`);
});

test('a fixed value beside the state is read as itself', async () => {
	const page = await compilePage(
		'const size = 3; let count = state(1); return { count, size, unit: `px`, go() { count++; } };',
		'{a.count}{a.size}{a.unit}',
	);
	expect(page.errors).toEqual([]);
});

test('a function of the file handed out by the store is called with its arguments', async () => {
	const page = await compilePage('let count = state(1); return { count, go: log };');
	expect(page.errors).toEqual([]);
	expect(page.handler).toContain('log(...values)');
});

test('a setter stops the build and names a method', async () => {
	const page = await compilePage(
		'let count = state(1); return { get count() { return count; }, set count(v: number) { count = v; }, go() { count++; } };',
	);
	expect(page.errors).toEqual(['MARKLESS_SHARED_SETTER_UNSUPPORTED']);
});

test.each([
	['MARKLESS_SHARED_RETURNS_TWICE', 'let count = state(1); if (count > 5) { return { count, go() { count = 0; } }; } return { count, go() { count++; } };', '{a.count}'],
	['MARKLESS_SHARED_METHOD_IN_MARKUP', 'let count = state(1); return { count, twice() { return count * 2; }, go() { count++; } };', '{a.twice()}'],
	['MARKLESS_SHARED_CALL_UNBOUND', 'let count = state(1); return { count, go() { count++; } };', '{box().count}'],
])('%s stops a page the browser could not follow', async (code, factory, shown) => {
	expect((await compilePage(factory, shown)).errors).toEqual([code]);
});

test.each([
	['a getter', 'return { count, get double() { return this.count * 2; }, go() { count++; } };'],
	['a method', 'return { count, go() { this.count++; } };'],
	['an arrow inside a method', 'return { count, go() { [1].forEach(() => { this.count++; }); } };'],
])('%s that reads this stops the build', async (_, returned) => {
	const page = await compilePage(`let count = state(1); ${returned}`);
	expect(new Set(page.errors)).toContain('MARKLESS_SHARED_THIS_UNSUPPORTED');
});

test('this of a function written inside a method is its own', async () => {
	const page = await compilePage(
		'let count = state(1); return { count, go() { const box = { n: 2, read: function () { return this.n; } }; count = box.read(); } };',
	);
	expect(page.errors).not.toContain('MARKLESS_SHARED_THIS_UNSUPPORTED');
});

test.each([
	['a parameter', 'go(by = 5) { add(by); }'],
	['a local', 'go() { const by = 5; add(by); }'],
	['a state name', 'go() { const count = 5; add(count); }'],
])('a local function keeps its own names beside %s of the method that calls it', async (_, method) => {
	const page = await compilePage(
		`let count = state(1); const by = 2; const add = (n: number) => { count += n * by; }; return { count, ${method} };`,
	);
	expect(page.errors).toEqual([]);
	expect(page.handler).toMatch(/const by = 2;[\s\S]*return \(\(/);
	expect(page.handler).toContain(`graphNodeId: "${COUNT}"`);
});

const LIMITS = { './limits.ts': { stop: { parameters: [] } } };

test('an imported function handed out by the store is one the imported file exports', async () => {
	const factory = 'let count = state(1); return { count, go: stop };';
	const page = await compilePage(factory, undefined, LIMITS);
	expect(page.errors).toEqual([]);
	expect(page.handler).toContain('stop(...values)');
	expect((await compilePage(factory)).asked).toEqual(['./limits.ts']);
});

test('an imported value handed out by the store stops the build and names a getter', async () => {
	const page = await compilePage(
		'let count = state(1); return { count, LIMIT, go() { count++; } };',
		'{a.LIMIT}',
		LIMITS,
	);
	expect(page.errors).toEqual(['MARKLESS_SHARED_IMPORT_UNKNOWN']);
	expect(JSON.stringify(page.refused[0])).toContain('get LIMIT() { return LIMIT; }');
	const getter = await compilePage(
		'let count = state(1); return { count, get LIMIT() { return LIMIT; }, go() { count++; } };',
		'{a.LIMIT}',
		LIMITS,
	);
	expect(getter.errors).toEqual([]);
});

test.each([
	['an attribute', "<i class={a.isPast(3) ? 'on' : 'off'}>x</i>"],
	['a value handed to a component', '<Mark on={a.isPast(3)} />'],
	['a value handed to a component in a row', '@for (const n of [1, 2]; key n) { <Mark on={a.isPast(n)} /> }'],
])('a method called in %s stops the build', async (_, shown) => {
	const page = await compilePage(
		'let count = state(1); return { count, isPast(n: number) { return count > n; }, go() { count++; } };',
		shown,
	);
	expect(page.errors).toEqual(['MARKLESS_SHARED_METHOD_IN_MARKUP']);
});

test.each([
	['in markup', '{a.go()}', ''],
	['in an attribute', '<i class={a.go()}>x</i>', ''],
])('a method that changes state, called %s, is sent to attach or a handler', async (_, shown) => {
	const page = await compilePage('let count = state(1); return { count, go() { count = 0; } };', shown);
	expect(page.errors).toEqual(['MARKLESS_SHARED_METHOD_IN_MARKUP']);
	expect(page.refused[0]!.suggestions?.[0]?.message).toContain('`attach={() => a.go()}`');
	expect(JSON.stringify(page.refused[0])).not.toContain('getter');
});

test('a method called in a handler written in an attribute is fine', async () => {
	const page = await compilePage(
		'let count = state(1); return { count, isPast(n: number) { return count > n; }, go() { count++; } };',
		'<i onClick={() => { if (a.isPast(3)) a.go(); }}>x</i>',
	);
	expect(page.errors).toEqual([]);
});

test('a method with an argument in markup is not told to become a getter', async () => {
	const page = await compilePage(
		'let count = state(1); return { count, isPast(n: number) { return count > n; }, go() { count++; } };',
		"{a.isPast(3) ? 'yes' : 'no'}",
	);
	expect(page.errors).toEqual(['MARKLESS_SHARED_METHOD_IN_MARKUP']);
	expect(JSON.stringify(page.refused[0])).not.toContain('getter');
});

test.each([
	['an array', "const pages = ['a', 'b'];", 'pages.length'],
	['an object', 'const by = { one: 1 };', 'by.one'],
	['a value made of another', 'const pages = [1]; const last = pages.length - 1;', 'last'],
	['a value of the file', 'const most = LIMIT + 1;', 'most'],
	['a let nothing writes', 'let step = 2;', 'step'],
])('%s declared beside the state travels with a method and a computed', async (_, declared, read) => {
	const method = await compilePage(`${declared} let count = state(1); return { count, go() { count = count + ${read}; } };`);
	expect(method.errors).toEqual([]);
	expect(method.handler).toContain(declared.split(';')[0]!.replace(/^(let|const) /, 'const ').split(' = ')[0]);
	const derived = await compilePage(
		`${declared} let count = state(1); const shown = computed(() => count + ${read}); return { shown, go() { count++; } };`,
		'{a.shown}',
	);
	expect(derived.errors).toEqual([]);
	expect(derived.derived).toContain(declared.split(';')[0]!.replace(/^(let|const) /, 'const ').split(' = ')[0]);
});

test.each([
	['what a call returned', 'const id = Math.random();', 'id'],
	['an expression over state', 'const start = count * 2;', 'start'],
	['a new object', 'const seen = new Map();', 'seen.size'],
	['a pattern that remembers its place', 'const next = /a/g;', 'next.lastIndex'],
])('%s is refused in a method, because a copy would be another value', async (_, declared, read) => {
	const page = await compilePage(`let count = state(1); ${declared} return { count, go() { count = count + ${read}; } };`);
	expect(page.refused.length).toBeGreaterThan(0);
	expect(page.refused[0]!.message).toContain(declared.split(' ')[1]!);
	const unused = await compilePage(`let count = state(1); ${declared} return { count, go() { count++; } };`);
	expect(unused.errors).toEqual([]);
});
