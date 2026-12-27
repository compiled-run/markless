import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A condition over a member of a value worked out on the spot follows the state that value is made from.

async function dependencies(condition: string, props = '') {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
import { keep } from './keep.ts';
export default function Page(${props}) @{
	let later = state(null);
	let items = state([]);
	let more = state([]);
	let on = state(true);
	let name = state('a');
	<main>@if (${condition}) { <b>yes</b> } @else { <i>no</i> }</main>
}`,
	});
	const reads = compiled.protocolView.branches![0]!.testReads.map((read) => read.graphNodeId);
	expect(reads).toHaveLength(1);
	return compiled.semanticGraph.graphBindings
		.find(({ id }) => id === reads[0])!
		.dependencies!.map(({ graphNodeId }) => graphNodeId)
		.sort();
}

for (const [condition, reads] of [
	['(later?.items ?? []).length', ['state:later']],
	['(items || []).length > 0', ['state:items']],
	['(on ? items : more).length', ['state:items', 'state:more', 'state:on']],
	['(later ?? { items }).items.length', ['state:items', 'state:later']],
	['(items ?? [])[0]?.on', ['state:items']],
	['[...items, ...more].length', ['state:items', 'state:more']],
	['items.filter((item) => item.on).length', ['state:items']],
	['items.filter(keep).length', ['state:items']],
	['items.slice(0, 2)[0]', ['state:items']],
	['Object.keys(later ?? {}).length', ['state:later']],
	['new Set(items).size', ['state:items']],
	['new Date(name).getTime() > 0', ['state:name']],
	['Math.max(...items) > 1', ['state:items']],
	['name in { a: 1 }', ['state:name']],
] as const)
	test(`@if (${condition}) follows the state it reads`, async () => {
		expect(await dependencies(condition)).toEqual(reads);
	});

test('a name an arrow binds inside the worked out value is not a read', async () => {
	expect(await dependencies('items.map((name) => name.id).filter(Boolean).length')).toEqual(['state:items']);
});

test('a condition over a prop follows the prop', async () => {
	expect(await dependencies('(order?.lines ?? []).length', '{ order }')).toEqual(['prop:props']);
});
