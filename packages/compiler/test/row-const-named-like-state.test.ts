import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A const of a row or an arm that has the name of a state, a computed or a prop is its own value, never that one.

async function compile(body: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { computed, state } from '@markless/core';
export function Page({ label }: { label: string }) @{
	let name = state('page');
	let other = state(1);
	const total = computed(() => name.length);
	let items = state([{ id: 1, title: 'a' }]);
	<main onClick={() => { name = 'later'; other++; items = [...items]; }}>
		<h1>{name} {total} {label}</h1>
		${body}
	</main>
}`,
	});
	return {
		errors: collectTsrxModuleDiagnostics(compiled).flatMap(({ code, severity }) =>
			severity === 'error' ? [code] : [],
		),
		texts: compiled.semanticGraph.markup.chunks
			.filter(({ kind }) => kind !== 'template')
			.flatMap(({ slots }) => slots)
			.flatMap((slot) => (slot.kind === 'text' ? [slot.residue] : [])),
	};
}

const row = (body: string) => `@for (const item of items; key item.id) { ${body} }`;

for (const hidden of ['name', 'total', 'label'])
	test(`a row const named ${hidden} shows what the row gives it`, async () => {
		expect(await compile(row(`const ${hidden} = item.title; <p>{${hidden}}</p>`))).toEqual({
			errors: [],
			texts: [{ kind: 'authored-expression', source: '(item.title)' }],
		});
	});

test('a row const over another state leaves the page free to write the state whose name it has', async () => {
	expect(await compile(row('const name = other; <p>{name}</p>'))).toEqual({
		errors: [],
		texts: [{ kind: 'authored-expression', source: '(other)' }],
	});
});

test('a state made in an @if is that state, also when its name is used twice', async () => {
	const own =
		'@if (other > 0) { let draft = state(0); <button onClick={() => draft++}>{draft}</button> }';
	const { errors, texts } = await compile(own);
	expect(errors).toEqual([]);
	expect(texts).toMatchObject([{ kind: 'graph-read' }]);
});
