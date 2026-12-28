import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const CODE = 'MARKLESS_BODY_VALUE_WRITES_STATE';

async function found(setup: string, markup: string) {
	const source = `import { computed, state } from '@markless/core';
import { listen } from './listen.ts';
export default function Page() @{
	let n = state(0);
	const o = state({ count: 0 });
	${setup}
	<main>${markup}<b>{n}{o.count}</b><button onClick={() => { n++; o.count++; }}>x</button></main>
}
`;
	const { semanticGraph, symbolModules } = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source,
		symbols: [],
	});
	return [...semanticGraph.diagnostics, ...symbolModules.diagnostics]
		.filter(({ severity }) => severity === 'error')
		.map(({ code, primarySpan: span }) => [
			code,
			span && source.slice(span.start, span.end + 2),
			span?.start,
		]);
}
const at = (setup: string, written: string) =>
	`import { computed, state } from '@markless/core';
import { listen } from './listen.ts';
export default function Page() @{
	let n = state(0);
	const o = state({ count: 0 });
	`.length + setup.indexOf(written);

test.each([
	[
		'a timer with n++',
		'const id = setInterval(() => n++, 9);',
		'<p title={String(id)}>a</p>',
		'n++',
	],
	[
		'an assignment',
		'const id = listen(() => { n = 3; });',
		'<p title={String(id)}>a</p>',
		'n = 3',
	],
	[
		'a compound assignment',
		'const id = listen(() => { n += 1; });',
		'<p title={String(id)}>a</p>',
		'n +=',
	],
	['a field', 'const id = listen(() => { o.count++; });', '<p>{id} {n}</p>', 'o.count++'],
	['a style', 'const id = listen(() => { n = 3; });', '<p style={{ order: id }}>a</p>', 'n = 3'],
	[
		'a value shown in an @if',
		'const id = listen(() => { n = 3; });',
		'@if (n > 0) { <i>{id}</i> }',
		'n = 3',
	],
	[
		'a value a computed reads',
		'const id = listen(() => { n = 3; }); const c = computed(() => id + n);',
		'<p>{c}</p>',
		'n = 3',
	],
])(
	'%s inside a shown value is named where the body writes it',
	async (_, setup, markup, written) => {
		const start = at(setup, written);
		expect(await found(setup, markup)).toEqual([
			[CODE, expect.stringContaining(written.slice(0, 1)), start],
		]);
	},
);

test.each([
	['nothing shows', 'const id = setInterval(() => n++, 9);', ''],
	[
		'a handler reads',
		'const id = setInterval(() => n++, 9);',
		'<button onClick={() => clearInterval(id)}>stop</button>',
	],
	[
		'only reads state',
		'const id = listen(() => { console.log(n); });',
		'<p title={String(id)}>a</p>',
	],
	[
		'writes a variable of its own',
		'const id = listen(() => { let n = 1; n = 2; });',
		'<p title={String(id)}>a</p>',
	],
])('a call whose value %s stays as it was', async (_, setup, markup) => {
	expect(await found(setup, markup)).toEqual([]);
});

test('a write in a computed the author wrote keeps its own error alone', async () => {
	const errors = await found('const id = computed(() => { n = 4; return n; });', '<p>{id}</p>');
	expect(errors.map(([code]) => code)).toEqual(['MARKLESS_STATE_WRITE_IN_COMPUTED']);
});

test('a destructured write inside a shown value is named where the page shows it', async () => {
	const errors = await found(
		'const id = listen(() => { [n] = [3]; });',
		'<p title={String(id)}>a</p>',
	);
	expect(errors).toEqual([[CODE, expect.stringContaining('String(id)'), expect.any(Number)]]);
});

test.each([
	[
		'after an unrelated call that writes it',
		'const other = listen(() => { n = 1; });',
		'',
		['n = 3'],
	],
	[
		'beside another shown one',
		'const other = listen(() => { n = 1; });',
		'<i title={String(other)}>b</i>',
		['n = 1', 'n = 3'],
	],
	[
		'beside a handler that writes it',
		'const other = () => { n = 1; };',
		'<button onClick={other}>x</button>',
		['n = 3'],
	],
])('a write %s is named at its own place', async (_, before, markup, written) => {
	const setup = `${before} const id = listen(() => { n = 3; });`;
	const errors = await found(setup, `<p title={String(id)}>a</p>${markup}`);
	expect(errors.map(([, , start]) => start).sort()).toEqual(
		written.map((write) => at(setup, write)),
	);
});

test('a computed that writes the same state does not hide the write in a shown value', async () => {
	const setup =
		'const c = computed(() => { n = 4; return n; }); const id = listen(() => { n = 3; });';
	const errors = await found(setup, '<p title={String(id)}>{c}</p>');
	expect(errors.map(([code]) => code).sort()).toEqual([CODE, 'MARKLESS_STATE_WRITE_IN_COMPUTED']);
	expect(errors.find(([code]) => code === CODE)![2]).toBe(at(setup, 'n = 3'));
});
