import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A text or an attribute over a value worked out on the spot follows the state that value is made from.

async function compile(markup: string) {
	return compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
import { keep } from './keep.ts';
export function Panel({ order }) @{
	let items = state([]);
	let count = state(1);
	let actions = state([]);
	const isDone = (item) => item.done;
	const fits = (item) => item.price > count;
	<main onClick={() => { items = []; count += 1; actions = []; }}>${markup}</main>
}`,
	});
}

async function dependencies(markup: string) {
	const compiled = await compile(markup);
	const [read] = compiled.semanticGraph.templateReads;
	return compiled.semanticGraph.graphBindings
		.find(({ id }) => id === read!.computedGraphNodeId)
		?.dependencies!.map(({ graphNodeId }) => graphNodeId)
		.sort();
}

for (const [expression, reads] of [
	['(items ?? []).length', ['state:items']],
	['[...items].length', ['state:items']],
	['({ ...items[0] }).name', ['state:items']],
	['items.filter((item) => item.done).length', ['state:items']],
	['items.filter((item) => { return item.price > count; }).length', ['state:count', 'state:items']],
	['items.filter(isDone).length', ['state:items']],
	['items.filter(fits).length', ['state:count', 'state:items']],
	['items.filter(keep).length', ['state:items']],
	['Math.max(...items.map((item) => item.price))', ['state:items']],
	['new Map(items.map((item) => [item.id, item.name])).get(1)', ['state:items']],
	["new Intl.NumberFormat('en').format(count)", ['state:count']],
	['(() => count + 1)()', ['state:count']],
	['(order?.lines ?? []).length', ['prop:props']],
] as const)
	test(`${expression} follows the state it reads, as text and as an attribute`, async () => {
		expect(await dependencies(`<p>{${expression}}</p>`)).toEqual(reads);
		expect(await dependencies(`<p title={${expression}}>x</p>`)).toEqual(reads);
	});

test('a function handed over by name follows beside other text', async () => {
	expect(await dependencies('<p>{items.filter(isDone).length} of {count}</p>')).toEqual(['state:count', 'state:items']);
});

for (const expression of ['actions[0](count)', 'undeclared(count)'])
	test(`${expression} runs a function nobody can see, so it stops the build`, async () => {
		const errors = collectTsrxModuleDiagnostics(await compile(`<p>{${expression}}</p>`)).filter(
			({ severity }) => severity === 'error',
		);
		expect(errors.map(({ code }) => code)).toContain('MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED');
	});
