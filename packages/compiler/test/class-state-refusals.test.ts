import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

async function compiled(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Probe.tsui', source, symbols: [] });
	return {
		diagnostics: collectTsrxModuleDiagnostics(result),
		modules: result.symbolModules.modules,
	};
}

async function codes(source: string): Promise<string[]> {
	return (await compiled(source)).diagnostics.map((diagnostic) => diagnostic.code);
}

function component(prelude: string, initial: string, markup: string): string {
	return `import { state } from '@markless/core';
${prelude}
export function App() @{
	let cart = state(${initial});
	${markup}
}`;
}

const CART = 'class Cart { bags = 0; add(n) { this.bags += n; } addBags(n) { this.bags += n; } }';

test.each([
	['a project class', CART, 'new Cart()'],
	['an array of project class instances', CART, '[new Cart(), new Cart()]'],
	['a project class behind a type assertion', CART, '(new Cart() as Cart)'],
	['a local class that shadows the built-in Map', 'class Map { bags = 0; }', 'new Map()'],
	['a global the serializer cannot encode', '', 'new AbortController()'],
])('a state() value holding %s fails the build', async (_, prelude, initial) => {
	expect(await codes(component(prelude, initial, '<p>{cart.bags}</p>'))).toContain(
		'MARKLESS_STATE_CLASS_INSTANCE',
	);
});

test.each([
	['a plain object', '', '{ bags: 0 }'],
	['a built-in Map', '', 'new Map()'],
	['a built-in Set', '', 'new Set()'],
	['a built-in Date', '', 'new Date(0)'],
	['new Array()', '', 'new Array(3)'],
	['new Object()', '', 'new Object()'],
	['the result of a call', CART, 'Object.freeze({ bags: 0 })'],
])('a state() value holding %s builds', async (_, prelude, initial) => {
	expect(await codes(component(prelude, initial, '<p>{String(cart)}</p>'))).not.toContain(
		'MARKLESS_STATE_CLASS_INSTANCE',
	);
});

test('the class refusal names the binding, the expression and a rewrite', async () => {
	const { diagnostics } = await compiled(component(CART, 'new Cart()', '<p>{cart.bags}</p>'));
	const refusal = diagnostics.find((diagnostic) => diagnostic.code === 'MARKLESS_STATE_CLASS_INSTANCE');
	expect(refusal).toMatchObject({ severity: 'error' });
	expect(refusal?.message).toContain('state "cart"');
	expect(refusal?.message).toContain('`new Cart()`');
	expect(refusal?.why).toContain('methods');
	expect(refusal?.suggestions?.map((suggestion) => suggestion.message).join('\n')).toContain(
		'function',
	);
	expect(refusal?.primarySpan).toBeDefined();
});

test.each([
	['a method with its own name', 'cart.addBags(1)'],
	['a method named like Set.add', 'cart.add(1)'],
])('calling %s on a class instance in state fails the build', async (_, call) => {
	const { diagnostics, modules } = await compiled(
		component(CART, 'new Cart()', `<button onClick={() => { ${call}; }}>{cart.bags}</button>`),
	);
	const refusal = diagnostics.find(
		(diagnostic) => diagnostic.code === 'MARKLESS_STATE_CLASS_METHOD_CALL',
	);
	expect(refusal?.message).toContain(`\`${call}\``);
	expect(refusal?.message).toContain('"cart"');
	const handlers = modules.filter((module) => module.kind === 'event-handler');
	expect(handlers.map((module) => module.source).join('\n')).not.toContain('graph.call(');
});

test('calling a method on a class instance a state() row holds fails the build', async () => {
	expect(
		await codes(`import { state } from '@markless/core';
class Line { qty = 0; sku = 'a'; bump() { this.qty += 1; } }
export function App() @{
	let lines = state([new Line()]);
	<ul>
		@for (const line of lines; key line.sku) {
			<li><button onClick={() => { line.bump(); }}>{line.qty}</button></li>
		}
	</ul>
}`),
	).toContain('MARKLESS_STATE_CLASS_METHOD_CALL');
});

test('a collection method on a local class named Map is not lowered as the built-in', async () => {
	const { diagnostics, modules } = await compiled(
		component(
			'class Map { entries = {}; set(key, value) { this.entries[key] = value; } }',
			'new Map()',
			`<button onClick={() => { cart.set('a', 1); }}>{String(cart)}</button>`,
		),
	);
	expect(diagnostics.map((diagnostic) => diagnostic.code)).toContain(
		'MARKLESS_STATE_CLASS_METHOD_CALL',
	);
	const handlers = modules.filter((module) => module.kind === 'event-handler');
	expect(handlers.map((module) => module.source).join('\n')).not.toContain('graph.call(');
});

test('a collection method on the built-in Map is still a tracked write', async () => {
	const { diagnostics, modules } = await compiled(
		component('', 'new Map()', `<button onClick={() => { cart.set('a', 1); }}>{cart.size}</button>`),
	);
	expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	const handlers = modules.filter((module) => module.kind === 'event-handler');
	expect(handlers.map((module) => module.source).join('\n')).toContain('method: "set"');
});

test('data with a function beside it, and an instance built inside the handler, build', async () => {
	expect(
		(
			await compiled(
				component(
					'function addBags(cart, n) { cart.bags += n; }',
					'{ bags: 0 }',
					'<button onClick={() => { addBags(cart, 1); }}>{cart.bags}</button>',
				),
			)
		).diagnostics.filter((diagnostic) => diagnostic.severity === 'error'),
	).toEqual([]);
	expect(
		(
			await compiled(
				component(
					'class Counter { constructor(bags) { this.bags = bags; } add(n) { this.bags += n; } }',
					'{ bags: 0 }',
					'<button onClick={() => { const c = new Counter(cart.bags); c.add(1); cart.bags = c.bags; }}>{cart.bags}</button>',
				),
			)
		).diagnostics.filter((diagnostic) => diagnostic.severity === 'error'),
	).toEqual([]);
});

test('a method of a class instance in state used as an event handler fails the build', async () => {
	const { diagnostics } = await compiled(
		component(CART, 'new Cart()', '<button onClick={cart.add}>{cart.bags}</button>'),
	);
	const refusal = diagnostics.find(
		(diagnostic) => diagnostic.code === 'MARKLESS_STATE_CLASS_METHOD_UNBOUND',
	);
	expect(refusal?.severity).toBe('error');
	expect(refusal?.message).toContain('`onClick={cart.add}`');
	expect(refusal?.message).toContain('state "cart"');
	expect(refusal?.suggestions?.[0]?.message).toContain('() => cart.add()');
});

test('a method of a class instance a state() row holds, used as an event handler, fails the build', async () => {
	expect(
		await codes(`import { state } from '@markless/core';
class Line { qty = 0; sku = 'a'; bump() { this.qty += 1; } }
export function App() @{
	let lines = state([new Line()]);
	<ul>
		@for (const line of lines; key line.sku) {
			<li><button onClick={line.bump}>{line.sku}</button></li>
		}
	</ul>
}`),
	).toContain('MARKLESS_STATE_CLASS_METHOD_UNBOUND');
});

test('a method of a class instance in state wrapped in an arrow is not refused as unbound', async () => {
	expect(
		await codes(component(CART, 'new Cart()', '<button onClick={() => cart.add(1)}>{cart.bags}</button>')),
	).not.toContain('MARKLESS_STATE_CLASS_METHOD_UNBOUND');
});

test('a callback parameter that shadows a state name is not that state', async () => {
	const source = (initial: string) => `import { state } from '@markless/core';
${CART}
const others = [{ id: 1, save() {} }];
export function App() @{
	let cart = state(${initial});
	<div>
		{cart.bags}
		{others.map((cart) => <button onClick={cart.save}>{'save'}</button>)}
	</div>
}`;
	const onMain = await codes(source('{ bags: 0 }'));
	expect(onMain).not.toContain('MARKLESS_STATE_CLASS_METHOD_UNBOUND');
	expect(onMain.filter((code) => code.startsWith('MARKLESS_STATE_CLASS'))).toEqual([]);
	expect(await codes(source('new Cart()'))).not.toContain('MARKLESS_STATE_CLASS_METHOD_UNBOUND');
});

test('a field of plain-object state used as a handler is not refused as a class method', async () => {
	expect(
		await codes(component('', '{ bags: 0 }', '<button onClick={cart.bags}>{cart.bags}</button>')),
	).not.toContain('MARKLESS_STATE_CLASS_METHOD_UNBOUND');
});

test('a constant bound to a class instance, then put in state, fails the build', async () => {
	const { diagnostics, modules } = await compiled(`import { state } from '@markless/core';
${CART}
export function App() @{
	const inst = new Cart();
	let cart = state(inst);
	<button onClick={() => { cart.add(1); }}>{cart.bags}</button>
}`);
	const found = diagnostics.map((diagnostic) => diagnostic.code);
	expect(found).toContain('MARKLESS_STATE_CLASS_INSTANCE');
	expect(found).toContain('MARKLESS_STATE_CLASS_METHOD_CALL');
	const handlers = modules.filter((module) => module.kind === 'event-handler');
	expect(handlers.map((module) => module.source).join('\n')).not.toContain('graph.call(');
});

test('a carried subclass is printed after the class it extends', async () => {
	const { modules } = await compiled(`import { state } from '@markless/core';
class Base { one() { return 1; } }
class Derived extends Base { two() { return 2; } }
export function App() @{
	let count = state(new Derived().two());
	<button onClick={() => { count += 1; }}>{count}</button>
}`);
	const initializer = modules.find((module) => module.kind === 'state-initializer')?.source ?? '';
	expect(initializer.indexOf('class Base')).toBeGreaterThan(-1);
	expect(initializer.indexOf('class Base')).toBeLessThan(initializer.indexOf('class Derived'));
});

test('a TypeScript parameter property is a diagnostic, not a thrown exception', async () => {
	const { diagnostics } = await compiled(`import { state } from '@markless/core';
class Item { constructor(public sku: string) {} }
const item = new Item('a');
export function App() @{
	let count = state(0);
	<button onClick={() => { count = item.sku.length; }}>{count}</button>
}`);
	const refusal = diagnostics.find(
		(diagnostic) => diagnostic.code === 'MARKLESS_TYPE_STRIP_PARAMETER_PROPERTY',
	);
	expect(refusal?.severity).toBe('error');
	expect(refusal?.message).toContain('Item');
	expect(refusal?.message).toContain('sku');
	expect(refusal?.primarySpan).toBeDefined();
});

test('a field assigned in the constructor builds', async () => {
	expect(
		(
			await compiled(`import { state } from '@markless/core';
class Item { sku: string; constructor(sku: string) { this.sku = sku; } }
const item = new Item('a');
export function App() @{
	let count = state(0);
	<button onClick={() => { count = item.sku.length; }}>{count}</button>
}`)
		).diagnostics.filter((diagnostic) => diagnostic.severity === 'error'),
	).toEqual([]);
});

const TALLY = `class Base { reset() { this.n = 0; } }
class Tally extends Base {
	n = 7;
	list = [1];
	add() { this.n++; }
	bump() { this.n += 1; }
	drop() { delete this.n; }
	twice() { this.bump(); }
	later() { [1].forEach(() => { this.n++; }); }
	collect() { this.list.push(2); }
	arrow = () => { this.n++; };
	label() { return 'n' + this.n; }
	both() { return this.label() + this.list.length; }
	own() { const other = { n: 0, set() { this.n = 1; } }; other.set(); return other.n; }
	static make() { return 1; }
}`;
const assigned = (press: string, initial = 'null', write = 'cart = new Tally()', prelude = TALLY) =>
	component(
		prelude,
		initial,
		`<main><button onClick={() => { ${press}; }}>go</button><button onClick={() => { ${write}; }}>set</button><p>{String(cart)}</p></main>`,
	);

test.each([
	['named like a Set method', 'cart.add()'],
	['that changes a field', 'cart.bump()'],
	['that deletes a field', 'cart.drop()'],
	['that calls another method that does', 'cart.twice()'],
	['that changes a field in a callback', 'cart.later()'],
	['that changes a list it holds', 'cart.collect()'],
	['written as an arrow field', 'cart.arrow()'],
	['of the class it extends', 'cart.reset()'],
	['through ?.', 'cart?.bump()'],
	['through !', 'cart!.bump()'],
])('a method %s, on an instance a handler put in state, fails the build', async (_, call) => {
	const { diagnostics, modules } = await compiled(assigned(call));
	const refusal = diagnostics.find((item) => item.code === 'MARKLESS_STATE_CLASS_METHOD_CALL');
	expect(refusal?.severity).toBe('error');
	expect(refusal?.message).toContain(`\`${call}\``);
	expect(refusal?.message).toContain('`Tally` instance state "cart"');
	expect(modules.map((module) => module.source).join('\n')).not.toContain('graph.call(');
});

test.each([
	['assigned with ??=', 'cart.bump()', 'null', 'cart ??= new Tally()'],
	['in a field', 'cart.tally.bump()', '{ tally: null }', 'cart.tally = new Tally()'],
	['inside a new object', 'cart.tally.bump()', 'null', 'cart = { tally: new Tally() }'],
	['through a constant', 'cart.bump()', 'null', 'const next = new Tally(); cart = next'],
])('the refusal follows an instance %s', async (_, press, initial, write) => {
	expect(await codes(assigned(press, initial, write))).toContain('MARKLESS_STATE_CLASS_METHOD_CALL');
});

test.each([
	['pushed into the list', 'lines.push(new Line())'],
	['in a new list', 'lines = [new Line()]'],
])('the refusal follows a row whose item is an instance %s', async (_, write) => {
	expect(
		await codes(`import { state } from '@markless/core';
class Line { qty = 0; sku = 'a'; bump() { this.qty += 1; } }
export function App() @{
	let lines = state<Line[]>([]);
	<main>
		<button onClick={() => { ${write}; }}>add</button>
		<ul>@for (const line of lines; key line.sku) { <li><button onClick={() => { line.bump(); }}>{line.qty}</button></li> }</ul>
	</main>
}`),
	).toContain('MARKLESS_STATE_CLASS_METHOD_CALL');
});

test.each([
	['changing its fields', 'cart.n++'],
	['a method that only reads', "document.title = cart.label()"],
	['a method that calls one that only reads', 'document.title = cart.both()'],
	['a method that changes an object of its own', 'document.title = String(cart.own())'],
])('%s on an instance a handler put in state builds', async (_, press) => {
	expect((await codes(assigned(press))).filter((code) => code.startsWith('MARKLESS_STATE_CLASS'))).toEqual([]);
});

test.each([
	['a browser object', 'cart.abort()', 'cart = new AbortController()', ''],
	['a Map', "cart.set('a', 1)", 'cart = new Map()', ''],
	['a plain object with a method name of its own', 'cart.bump = 1', 'cart = { bump: 0 }', ''],
])('a call on %s a handler put in state builds', async (_, press, write, prelude) => {
	expect((await codes(assigned(press, 'null', write, prelude))).filter((code) => code.startsWith('MARKLESS_STATE_CLASS'))).toEqual([]);
});

test('a name over the state is not the state the instance was put in', async () => {
	expect(
		await codes(assigned('[new Tally()].forEach((cart) => { cart.bump(); })')),
	).not.toContain('MARKLESS_STATE_CLASS_METHOD_CALL');
});
