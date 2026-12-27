import { expect, test } from 'vitest';
import { buildSemanticGraph } from '../src/index.ts';

const codesFor = async (initial: string) =>
	(
		await buildSemanticGraph({
			filename: 'src/Handlers.tsui',
			source: `import { state } from '@markless/core';
const pick = () => 1;
const again = pick;
function declared() { return 1; }
class Point { x = 0; }
const user = { name: 'Ada' };
const tools = { name: 'Ada', run: () => 1 };
let later = () => 1;
later = null;
export function App() @{
	let handlers = state(${initial});
	let out = state(0);
	<button onClick={() => { out = 1; }}>{out}</button>
}`,
		})
	).diagnostics.map((diagnostic) => diagnostic.code);

test.each([
	['an arrow function', '{ fn: () => 1 }'],
	['a function expression in an array', '[function () { return 1; }]'],
	['a method', '{ run() { return 1; } }'],
	['a nested arrow', '{ deep: { fn: () => 1 } }'],
	['a bare arrow', '() => 1'],
	['a named arrow', 'pick'],
	['a second name for an arrow', 'again'],
	['a function declaration', 'declared'],
	['a class', 'Point'],
	['a named function in an object', '{ fn: pick }'],
	['a named function by its short form', '{ pick }'],
	['a named function in an array', '[pick]'],
	['a named object with a function in it', 'tools'],
	['a named function behind a cast', '(pick as unknown)'],
])('a state() value holding %s fails the build', async (_, initial) => {
	expect(await codesFor(initial)).toContain('MARKLESS_STATE_FUNCTION_UNSERIALIZABLE');
});

test.each([
	['plain data', "{ name: 'pick', count: 1, tags: ['a'] }"],
	['the result of a call', 'pick()'],
	['the result of a call by its second name', 'again()'],
	['a named object', 'user'],
	['a field named like a function', "{ pick: 'one' }"],
	['a name written again', 'later'],
])('a state() value holding %s is data', async (_, initial) => {
	expect(await codesFor(initial)).not.toContain('MARKLESS_STATE_FUNCTION_UNSERIALIZABLE');
});

test('the refusal names the function and the state in author terms', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Handlers.tsui',
		source: `import { state } from '@markless/core';
export function App() @{
	let handlers = state({ fn: () => 1 });
	<p>{handlers.fn === undefined ? 'none' : 'some'}</p>
}`,
	});
	expect(graph.diagnostics).toContainEqual(
		expect.objectContaining({
			code: 'MARKLESS_STATE_FUNCTION_UNSERIALIZABLE',
			severity: 'error',
			message: expect.stringContaining('state "handlers" holds a function, `() => 1`'),
		}),
	);
});

test('a name that a component declares over a function is not that function', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Handlers.tsui',
		source: `import { state } from '@markless/core';
const hi = () => 'Ada';
export function App({ hi }: { hi: string }) @{
	let name = state(hi);
	<p>{name}</p>
}`,
	});
	expect(graph.diagnostics).toEqual([]);
});

test('the refusal of a named function names it as the author wrote it', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Handlers.tsui',
		source: `import { state } from '@markless/core';
const hi = () => 'Ada';
export function App() @{
	let greet = state(hi);
	let text = state('');
	<button onClick={() => (text = greet())}>{text}</button>
}`,
	});
	expect(graph.diagnostics).toContainEqual(
		expect.objectContaining({
			code: 'MARKLESS_STATE_FUNCTION_UNSERIALIZABLE',
			severity: 'error',
			message: expect.stringContaining('state "greet" holds a function, `hi`'),
		}),
	);
});
