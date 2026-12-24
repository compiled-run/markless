import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

async function compilePage(factory: string, shown = '{a.count}') {
	const compile = (file: string, source: string, importedModuleInterfaces = {}) =>
		compileTsrxModule({
			id: `/app/${file}`,
			moduleId: `/app/${file}`,
			filename: `/app/${file}`,
			source,
			symbols: [],
			importedModuleInterfaces,
		});
	const box = await compile(
		'box.tsrx',
		`import { shared, state } from '@markless/core';
function log(value: number) { console.log(value); }
export const box = shared(() => { ${factory} });
`,
	);
	const page = await compile(
		'page.tsrx',
		`import { box } from './box.tsrx';
export default function Page() @{
	const a = box();
	<main><b>${shown}</b><button onClick={() => { a.go(); }}>go</button></main>
}
`,
		{ './box.tsrx': box.moduleGraphInterface },
	);
	const errors = [box, page].flatMap((module) =>
		collectTsrxModuleDiagnostics(module).flatMap(({ severity, code }) => (severity === 'error' ? [code] : [])),
	);
	const sources = (kind: string) =>
		page.symbolModules.modules.filter((module) => module.kind === kind).map(({ source }) => source);
	return { errors, handler: sources('event-handler').join('\n'), derived: sources('sync-computed-derive').join('\n') };
}

const COUNT = 'shared:/app/box.tsrx#box/state:count';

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
