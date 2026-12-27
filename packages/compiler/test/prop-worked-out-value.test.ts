import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A value handed to a component follows the state it is worked out from, in the component and in a list row.

const page = (prop: string, place: (child: string) => string) => `import { state } from '@markless/core';
import { Child } from './child.tsui';
export function Panel({ order }) @{
	let items = state([]);
	let name = state('a');
	let count = state(1);
	let actions = state([]);
	let boxes = state([{ id: 1 }]);
	const prefix = 'is-';
	const first = items.length + 1;
	const title = () => name + count;
	const label = (id) => name + id;
	const early = title();
	<main onClick={() => { items = []; name += 'b'; count += 1; actions = []; }}>${place(`<Child value={${prop}} />`)}</main>
}`;
const places = [
	['the component', (child: string) => child],
	['a row', (child: string) => `@for (const box of boxes; key box.id) { <section>${child}</section> }`],
] as const;

async function compile(prop: string, place: (child: string) => string) {
	const compiled = await compileTsrxModule({ filename: 'src/Page.tsui', symbols: [], source: page(prop, place) });
	const value = compiled.semanticGraph.componentEdges[0]!.props.find(({ name }) => name === 'value');
	const binding = compiled.semanticGraph.graphBindings.find(
		({ id }) => value?.kind === 'graph-reference' && id === value.graphNodeId,
	);
	return {
		kind: value?.kind,
		reads: binding?.dependencies?.map(({ graphNodeId }) => graphNodeId).sort(),
		errors: collectTsrxModuleDiagnostics(compiled).flatMap(({ code, severity }) => (severity === 'error' ? [code] : [])),
	};
}

for (const [where, place] of places) {
	for (const [prop, reads] of [
		['(order?.lines ?? []).length', ['prop:props']],
		['[...items]', ['state:items']],
		['items.filter((item) => item.done)', ['state:items']],
		['new Set(items)', ['state:items']],
		['{ name, many: count }', ['state:count', 'state:name']],
		['[prefix + name]', ['state:name']],
		['title()', ['state:count', 'state:name']],
	] as const)
		test(`in ${where}, value={${prop}} follows the state it reads`, async () => {
			expect(await compile(prop, place)).toEqual({ kind: 'graph-reference', reads, errors: [] });
		});

	for (const prop of ['actions[0](name)', '{ name, pick: () => count }'])
		test(`in ${where}, value={${prop}} cannot be sent to the browser as a value, so it stops the build`, async () => {
			expect((await compile(prop, place)).errors).toEqual(['MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED']);
		});

	test(`in ${where}, a value built from a const over state keeps the const's first value`, async () => {
		for (const prop of ['{ first, name }', '{ early, name }'])
			expect(await compile(prop, place)).toEqual({ kind: 'opaque', reads: undefined, errors: [] });
	});
}

for (const prop of ['name + box.id', '{ name, box: box.id }', 'label(box.id)'])
	test(`in a row, value={${prop}} mixes the row's item with outside state; a child whose module was not read cannot be drawn again, so it stops the build`, async () => {
		expect((await compile(prop, places[1][1])).errors).toEqual(['MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED']);
	});
