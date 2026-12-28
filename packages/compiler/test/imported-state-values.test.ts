import { expect, test } from 'vitest';
import { analyzeModuleFunctionExports, compileTsrxModule } from '../src/index.ts';

const writesOf = (input: Parameters<typeof analyzeModuleFunctionExports>[0]) =>
	analyzeModuleFunctionExports(input).writes;

// A function or class from another file is refused in state just as one declared in the same file is.

const TOOLS = `
export const hi = () => 'Ada';
export function named() { return 'Ada'; }
export default function main() { return 'Ada'; }
export const user = { name: 'Ada' };
export const count = 1;
export class Base {
	n = 0;
	bump() { this.n++; }
}
export class Counter extends Base {
	list: string[] = [];
	constructor(n: number) { super(); this.n = n; }
	set = (n: number) => { this.n = n; };
	put(tag: string) { this.list.push(tag); }
	twice() { this.bump(); this.bump(); }
	reads() { return this.n + this.list.length; }
	static make() { return new Counter(1); }
}
const Hidden = class { n = 0; bump() { this.n++; } };
export { Hidden as Shown };
export const own = { hi: () => 'Ada', size: 2, inner: { Counter } };
export const list = [{ run() { return 'Ada'; } }, { run: 1 }];
export const plain = { name: 'Ada', of: [1, 2] };
`;
const facts = writesOf({ filename: 'src/tools.ts', source: TOOLS });

async function compiled(source: string, told = true) {
	const { semanticGraph } = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `import { state } from '@markless/core';\n${source}`,
		symbols: [],
		...(told ? { importedFunctionWrites: { './tools.ts': facts } } : {}),
	});
	return {
		codes: semanticGraph.diagnostics.map((diagnostic) => diagnostic.code),
		asked: semanticGraph.importedFunctionWriteRequests,
	};
}

const holding = (imports: string, initial: string) => `import ${imports} from './tools.ts';
export function Page() @{
	let value = state(${initial});
	<p>{String(value)}</p>
}`;
const calling = (imports: string, made: string, call: string) => `import ${imports} from './tools.ts';
export function Page() @{
	let c = state<any>(null);
	<button onClick={() => { if (c) { ${call}; } else { c = ${made}; } }}>{'go'}</button>
}`;

test('the facts of a class name the methods that change its instance, inherited ones too', () => {
	expect(facts.Counter?.changingMethods?.toSorted()).toEqual(['bump', 'put', 'set', 'twice']);
	expect(facts.Shown?.changingMethods).toEqual(['bump']);
	expect(facts.hi).toBeDefined();
	expect(facts.hi?.changingMethods).toBeUndefined();
	expect(facts.user).toBeUndefined();
});

test.each([
	['a function', '{ hi }', 'hi'],
	['a function under another name', '{ named as other }', 'other'],
	['the default function', 'main', 'main'],
	['a function of a namespace', '* as tools', 'tools.hi'],
	['a function in an object', '{ hi }', '{ greet: hi }'],
	['a class', '{ Counter }', 'Counter'],
	['an object that holds a function', '{ own }', 'own'],
	['an object that holds one, in an object', '{ own }', '{ tools: own }'],
	['a function held in an object', '{ own }', 'own.hi'],
	['an object that holds a class further in', '{ own }', 'own.inner'],
	['a function held in an object of a namespace', '* as tools', 'tools.own.hi'],
	['a list with an object that holds a method', '{ list }', 'list'],
	['the method of an object in a list', '{ list }', 'list[0].run'],
])('state that starts as %s from another file stops the build', async (_, imports, initial) => {
	const { codes } = await compiled(holding(imports, initial));
	expect(codes).toContain('MARKLESS_STATE_FUNCTION_UNSERIALIZABLE');
});

test.each([
	['data', '{ user }', 'user'],
	['a number', '{ count }', 'count'],
	['the result of a call', '{ hi }', 'hi()'],
	['data of a namespace', '* as tools', 'tools.user'],
	['an object and a list of data', '{ plain }', 'plain'],
	['data next to a function in an object', '{ own }', 'own.size'],
	['what a function held in an object returns', '{ own }', 'own.hi()'],
	['data in a list next to a method', '{ list }', 'list[1].run'],
	['a field named like an import', '{ hi }', "{ hi: 'one' }"],
	['a name the file does not export', '{ gone }', 'gone'],
])('state that starts as %s from another file builds', async (_, imports, initial) => {
	const { codes } = await compiled(holding(imports, initial));
	expect(codes).not.toContain('MARKLESS_STATE_FUNCTION_UNSERIALIZABLE');
});

test.each([
	['a function', 'own.hi', true],
	['data next to a function', 'own.size', false],
])('state that starts as %s held in an object of the same file', async (_, initial, stops) => {
	const { codes } = await compiled(`const own = { hi: () => 'Ada', size: 2 };
export function Page() @{
	let value = state(${initial});
	<p>{String(value)}</p>
}`);
	expect(codes.includes('MARKLESS_STATE_FUNCTION_UNSERIALIZABLE')).toBe(stops);
});

test('a prop with the name of an imported function is not that function', async () => {
	const { codes } = await compiled(`import { hi } from './tools.ts';
export const greeting = hi();
export function Page({ hi }: { hi: string }) @{
	let value = state(hi);
	<p>{value}</p>
}`);
	expect(codes).not.toContain('MARKLESS_STATE_FUNCTION_UNSERIALIZABLE');
});

test.each([
	['its own method', '{ Counter }', 'new Counter(1)', "c.put('a')"],
	['a method that calls another one', '{ Counter }', 'new Counter(1)', 'c.twice()'],
	['a method of the class it extends', '{ Counter }', 'new Counter(1)', 'c.bump()'],
	['a method held in a field', '{ Counter }', 'new Counter(1)', 'c.set(3)'],
	['a class under another name', '{ Counter as C }', 'new C(1)', 'c.bump()'],
	['a class expression', '{ Shown }', 'new Shown()', 'c.bump()'],
	['a class held in an object', '{ own }', 'new own.inner.Counter(1)', 'c.bump()'],
])('calling %s on an instance of an imported class stops the build', async (_, imports, made, call) => {
	expect((await compiled(calling(imports, made, call))).codes).toContain('MARKLESS_STATE_CLASS_METHOD_CALL');
});

test.each([
	['a method that only reads', 'c.reads()'],
	['a field written in place', 'c.n++'],
])('%s on an instance of an imported class builds', async (_, call) => {
	expect((await compiled(calling('{ Counter }', 'new Counter(1)', call))).codes).not.toContain(
		'MARKLESS_STATE_CLASS_METHOD_CALL',
	);
});

test('a compile asks about a file only when a state value or a method call depends on it', async () => {
	expect((await compiled(holding('{ hi }', 'hi'), false)).asked).toEqual(['./tools.ts']);
	expect((await compiled(calling('{ Counter }', 'new Counter(1)', 'c.bump()'), false)).asked).toEqual([
		'./tools.ts',
	]);
	expect((await compiled(holding('{ hi }', 'hi()'), false)).asked).toBeUndefined();
	expect((await compiled(calling('{ Counter }', 'new Counter(1)', 'c.n++'), false)).asked).toBeUndefined();
});
