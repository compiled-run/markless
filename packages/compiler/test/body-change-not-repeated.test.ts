import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { collectTsrxAuthorWarnings } from '../src/type-service.ts';

const MARKUP = `<main>
		<button onClick={() => { n++; }}>go</button>
		<p>@if (n > 0) { <b>{READ}</b> }</p>
	</main>`;

// What a build answers for the module, which exports no shared state.
const ANSWERED = { './load.ts': {} };

async function warnings(body: string, read = "list.join('-')", markup = MARKUP, importedFunctionWrites: object = ANSWERED) {
	const compiled = await compileTsrxModule({
		filename: 'src/page.tsui',
		symbols: [],
		importedFunctionWrites: importedFunctionWrites as typeof ANSWERED,
		source: `import { computed, element, state } from '@markless/core';
import { load, makeLog, viewer } from './load.ts';
class Counter { count = 1; }
export default ${body.includes('await') ? 'async ' : ''}function Page() @{
	let n = state(0);
	${body}
	${markup.replace('READ', read).replace('<main', body.includes('element()') ? '<main el={box}' : '<main')}
}
`,
	});
	return compiled.semanticGraph.diagnostics
		.filter(({ code }) => code === 'MARKLESS_BODY_CHANGE_NOT_REPEATED')
		.map(({ message, severity }) => ({ message, severity }));
}

test.each([
	[
		'a loop that also reads and writes state',
		'const list: number[] = []; for (const x of [1, 2]) { list.push(x); n += x; }',
		'Write `n += x` in a statement of its own.',
	],
	[
		'a loop that also changes a value from elsewhere',
		'const log = makeLog(); const list: number[] = []; for (const x of [1, 2]) { list.push(x); log.write(x); }',
		'Write `log.write(x)` in a statement of its own.',
	],
	[
		'a loop that returns',
		'const list: number[] = []; for (const x of [1, 2]) { if (x > 9) return; list.push(x); }',
		'Put the `return` in a statement before `list` is filled.',
	],
	[
		'a state that reads the list while it is filled',
		'const list: number[] = [1]; const size = state(list.length); list.push(2);',
		'Move `const size = state(list.length)` below the last change to `list`.',
	],
	[
		'a list of an awaited value',
		'const got = await load(); const next = got[0]; const list: number[] = []; list.push(next);',
		'Make `list` a `computed(async () => ...)` that does the waiting itself, and show it inside a `@try`.',
	],
	[
		'a list of a value of a class instance',
		'const list: number[] = []; const counter = new Counter(); list.push(counter.count);',
		'Make `list` a `computed(() => ...)` that creates everything it needs itself.',
	],
	[
		'a list of elements',
		'const list: unknown[] = []; const box = element(); list.push(box);',
		'Read the element in the event handler that needs `list`, and make `list` there.',
	],
	['a list from a function', 'const list = load(); list.push(3);', 'Change a copy: `const list = [...load()];`.'],
])('%s is reported with what to do', async (_, body, advice) => {
	const [warning, ...more] = await warnings(body);
	expect(warning?.message).toContain(advice);
	expect(warning?.severity).toBe('warning');
	expect(more).toEqual([]);
});

test('an object from a function is reported with a copy of it', async () => {
	const [warning] = await warnings("const list = viewer(); list.name = 'Ann';", 'list.name');
	expect(warning?.message).toContain('Change a copy: `const list = { ...viewer() };`.');
});

test.each([
	['a list filled in statements of their own', 'const list: number[] = []; for (const x of [1, 2]) list.push(x); n = 5;'],
	['a list filled in an @if-like statement', 'const list: number[] = []; if (n === 0) { list.push(2); }'],
	['a loop that also sets state', 'const list: number[] = []; for (const x of [1, 2]) { list.push(x); n = 5; }'],
	['a copy of a value from a function', 'const list = [...load()]; list.push(3);'],
	['a list from a function that is only read', 'const list = load(); const size = list.map((x) => x).length;'],
	['a change inside a function the body does not call', 'const list: number[] = []; const add = () => { list.push(1); n = 5; };'],
])('%s is not reported', async (_, body) => {
	expect(await warnings(body)).toEqual([]);
});

test('a list the page shows only once is not reported', async () => {
	const once = "<main><p>READ</p></main>";
	expect(
		await warnings('const list: number[] = []; for (const x of [1, 2]) { list.push(x); n += x; }', 'text', once),
	).toEqual([]);
});

test.each([
	['the value itself', "const list = viewer(); list.name = 'Ann';", 'list.name'],
	['a part of it', 'const shop = viewer(); const list = shop.items; list.push(3);', "list.join('-')"],
])('a file compiled alone says nothing of %s from an import, which may be shared state', async (_, body, read) => {
	expect(await warnings(body, read, MARKUP, {})).toEqual([]);
	expect(await warnings(body, read)).toHaveLength(1);
});

test('the editor, which sees one file, warns of a loop of its own and not of a value from an import', () => {
	const inEditor = (body: string, read: string) =>
		collectTsrxAuthorWarnings(`import { state } from '@markless/core';
import { viewer } from './viewer.tsui';
export default function Page() @{
	let n = state(0);
	${body}
	${MARKUP.replace('READ', read)}
}
`).map(({ code }) => code);
	expect(inEditor("const list = viewer(); list.name = 'Ann';", 'list.name')).toEqual([]);
	expect(inEditor('const list: number[] = []; for (const x of [1]) { list.push(x); n += x; }', 'list.length')).toEqual([
		'MARKLESS_BODY_CHANGE_NOT_REPEATED',
	]);
});

test.each([
	[
		'set after an await',
		'const got = await load(); n = got.length;',
		['Make `n` a `computed(async () => ...)` that does the waiting itself, and show it inside a `@try`.'],
	],
	[
		'set by an async function the body calls',
		'const fill = async () => { n = await load(); }; fill();',
		['Make `n` a `computed(async () => ...)` that does the waiting itself, and show it inside a `@try`.'],
	],
	[
		'set after an await, with a second state worked out from it',
		'let m = state(0); n = await load(); m = n + 1;',
		['Make `n` a `computed(async () => ...)`', 'or make it a `computed(() => ...)`. `m` is changed'],
	],
	[
		'an object from elsewhere, with one field changed',
		"let own = state(viewer()); own.name = 'Bo';",
		['Change a copy: `let own = state({ ...viewer() });`.'],
	],
	[
		'a list from elsewhere, with an item added',
		'let own = state(load().names); own.push(1);',
		['Change a copy: `let own = state([...load().names]);`.'],
	],
	['set with a computed', 'const twice = computed(() => n * 2); n = twice + 1;', ['with the computed `twice`']],
])('a state %s is reported with what to do', async (_, body, advice) => {
	const reported = await warnings(body, 'n');
	expect(reported.map(({ severity }) => severity)).toEqual(advice.map(() => 'warning'));
	for (const [index, text] of advice.entries()) expect(reported[index]?.message).toContain(text);
});

test.each([
	['set from values the body has', 'n = 5; for (const x of [1, 2]) n += x;'],
	['set only by a handler', 'const add = async () => { n = await load(); };'],
	['set from a timer', 'setTimeout(() => { n = 2; });'],
	['started from a copy', "let own = state({ ...viewer() }); own.name = 'Bo';"],
])('a state %s is not reported', async (_, body) => {
	expect(await warnings(body, 'n')).toEqual([]);
});
