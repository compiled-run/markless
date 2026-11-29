import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function dependenciesOf(source: string, graphNodeIds: ReadonlyArray<string>) {
	const result = await compileTsrxModule({ filename: 'src/Panel.tsrx', source, symbols: [] });
	return Object.fromEntries(
		graphNodeIds.map((id) => [
			id,
			result.protocolState.computed
				.find((computed) => computed.graphNodeId === id)
				?.dependencies?.map((dependency) => [dependency.graphNodeId, ...dependency.path].join('.')),
		]),
	);
}

test("a computed reads its own component's state, not a same-file component's prop of that name", async () => {
	const source = `
import { computed, state } from '@markless/core';
function Badge({ tab }: { tab: string }) @{
	<i>{tab}</i>
}
export function Panel() @{
	let tab = state('A');
	const label = computed(() => 'label ' + tab);
	const files = computed(async () => ({ name: 'files of ' + tab }));
	<section>
		<b>{label}</b>
		@try { <div><p>{files.name}</p><Badge tab={tab} /></div> } @pending { <p>Loading</p> }
	</section>
}
`;
	expect(await dependenciesOf(source, ['computed:label', 'computed:files'])).toEqual({
		'computed:label': ['state:tab'],
		'computed:files': ['state:tab'],
	});
});

test('the same holds with the components in the other order and other names', async () => {
	const source = `
import { computed, state } from '@markless/core';
export function Shelf() @{
	let shelf = state(2);
	const count = computed(() => shelf * 3);
	<ul><li>{count}</li><Tag shelf={shelf} /></ul>
}
function Tag({ shelf }: { shelf: number }) @{
	<em>{shelf}</em>
}
`;
	expect(await dependenciesOf(source, ['computed:count'])).toEqual({ 'computed:count': ['state:shelf'] });
});
