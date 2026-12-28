import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A @for over a list worked out on the spot follows the state that list is made from.

async function compile(list: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
export function Panel({ order }) @{
	let items = state([]);
	let count = state(1);
	const isDone = (item) => item.done;
	const fits = (item) => item.price > count;
	const visible = () => items.filter((item) => item.price > count);
	const counted = () => { count += 1; return items; };
	<main onClick={() => { items = []; count += 1; }}>
		@for (const item of ${list}; key item.id) { <p>{item.name}</p> }
	</main>
}`,
	});
	const [repeat] = compiled.semanticGraph.keyedRepeats;
	return {
		reads: compiled.semanticGraph.graphBindings
			.find(({ id }) => id === repeat?.collectionGraphNodeId)
			?.dependencies?.map(({ graphNodeId }) => graphNodeId)
			.sort(),
		said: collectTsrxModuleDiagnostics(compiled).map(({ code, severity, message }) => ({ code, severity, message })),
	};
}

for (const [list, reads] of [
	['(order ?? { lines: [] }).lines', ['prop:props']],
	['(order?.lines ?? []).filter((item) => item.done)', ['prop:props']],
	['[...items].sort((a, b) => b.price - a.price)', ['state:items']],
	['[{ id: 1 }, { id: 2 }].filter((item) => item.id <= count)', ['state:count']],
	['items.filter(isDone)', ['state:items']],
	['items.filter(fits)', ['state:count', 'state:items']],
	['visible()', ['state:count', 'state:items']],
	['visible().slice(0, 1)', ['state:count', 'state:items']],
] as const)
	test(`@for over ${list} follows the state it reads`, async () => {
		expect(await compile(list)).toEqual({ reads, said: [] });
	});

test('@for over a function that writes state cannot be worked out again, so the build warns and names what the list reads', async () => {
	const { said } = await compile('counted()');
	expect(said).toEqual([
		{
			code: 'MARKLESS_REPEAT_ROWS_FROZEN',
			severity: 'warning',
			message: expect.stringContaining('The list reads `count`'),
		},
	]);
});
