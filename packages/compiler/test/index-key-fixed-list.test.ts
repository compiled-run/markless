import { expect, test } from 'vitest';
import { buildSemanticGraph } from '../src/index.ts';

const CODE = 'MARKLESS_REPEAT_KEY_IS_INDEX';

async function indexKeyWarnings(source: string) {
	const graph = await buildSemanticGraph({ filename: 'src/page.tsrx', source });
	expect(graph.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	return graph.diagnostics.filter((diagnostic) => diagnostic.code === CODE).length;
}

const page = (input: { module?: string; body?: string; list: string }) => `
import { state } from '@markless/core';
${input.module ?? ''}
export function Page({ given }: { given: string[] }) @{
	${input.body ?? ''}
	<ul>
		@for (const word of ${input.list}; index i; key i) {
			<li>{word}</li>
		}
	</ul>
}`;

test.each([
	['a module const', { module: "const WORDS = ['a', 'b'];", list: 'WORDS' }],
	['an exported module const', { module: "export const WORDS = ['a', 'b'];", list: 'WORDS' }],
	['a module const built by a call', { module: 'const WORDS = Array.from({ length: 3 }, (_, n) => String(n));', list: 'WORDS' }],
	['a field of a module const', { module: "const BOOK = { words: ['a', 'b'] };", list: 'BOOK.words' }],
	['a list written in the loop', { list: "['a', 'b']" }],
	['a const list of the component', { body: "const words = ['a', 'b'];", list: 'words' }],
])('%s keyed by index gets no warning, since its rows never move', async (_name, input) => {
	expect(await indexKeyWarnings(page(input))).toBe(0);
});

test.each([
	['inside @if', '@if (open) { LIST }'],
	['inside @try', '@try { LIST } @catch { <p>no</p> }'],
	['in a row of a list that moves', '<ol>@for (const id of ids; key id) { <li>LIST</li> }</ol>'],
])('a module const keyed by index gets no warning %s', async (_name, around) => {
	const list = '<ul>@for (const word of WORDS; index i; key i) { <li>{word}</li> }</ul>';
	expect(
		await indexKeyWarnings(`
import { state } from '@markless/core';
const WORDS = ['a', 'b'];
export function Page() @{
	let open = state(true);
	let ids = state(['x']);
	<main><button onClick={() => { open = !open; ids = [...ids, 'y']; }}>go</button>${around.replace('LIST', list)}</main>
}`),
	).toBe(0);
});

test.each([
	['a state list', { body: "let words = state(['a', 'b']);", list: 'words' }],
	['a prop', { list: 'given' }],
	['a const list built from a prop', { body: 'const words = given.slice(1);', list: 'words' }],
	['a module let', { module: "let words = ['a', 'b'];", list: 'words' }],
	['a module const the module sorts', { module: "const WORDS = ['b', 'a'];\nexport function tidy() { WORDS.sort(); }", list: 'WORDS' }],
	['a module const the module writes into', { module: "const WORDS = ['b', 'a'];\nexport function tidy() { WORDS[0] = 'c'; }", list: 'WORDS' }],
	['a state list named like a module const', { module: "const words = ['a'];\nexport const first = words[0];", body: "let words = state(['a', 'b']);", list: 'words' }],
])('%s keyed by index keeps its warning', async (_name, input) => {
	expect(await indexKeyWarnings(page(input))).toBe(1);
});

test('a list out of the row of another list keeps its warning, even when a module const has the row name', async () => {
	expect(
		await indexKeyWarnings(`
import { state } from '@markless/core';
const group = { words: ['a'] };
export const size = group.words.length;
export function Page() @{
	let groups = state([{ id: 1, words: ['a', 'b'] }]);
	<main>
		@for (const group of groups; key group.id) {
			<ul>@for (const word of group.words; index i; key i) { <li>{word}</li> }</ul>
		}
	</main>
}`),
	).toBe(1);
});
