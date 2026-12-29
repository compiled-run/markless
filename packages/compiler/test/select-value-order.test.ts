import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const values = `<select value={name}><option value="z">Zoe</option><option value={name}>{name}</option></select><input value={name} /><i>{name}</i>`;
const write = ({ target }: { readonly target: { readonly kind: string; readonly name?: string } }) =>
	target.kind === 'text' ? 'text' : target.name;

test('a select takes its value after its options have theirs, on the page and in a block', async () => {
	const { protocolView } = await compileTsrxModule({
		filename: 'src/people.tsui',
		source: `import { state } from '@markless/core';
export default function People() @{
	let name = state('Ann');
	let open = state(true);
	<main><button onClick={() => { name = 'Eva'; open = !open; }}>go</button>${values}@if (open) { <p>${values}</p> }</main>
}`,
		symbols: [],
	});
	const inOrder = ['value', 'text', 'value', 'text', 'value'];
	const updates = protocolView.domUpdates;
	expect(updates.map(write)).toEqual(inOrder);
	expect(updates.at(-1)!.hostNodeId).not.toBe(updates[2]!.hostNodeId);
	expect(updates.at(-1)!.hostNodeId < updates[0]!.hostNodeId).toBe(true);
	expect(protocolView.branches![0]!.armRecords![0]!.domUpdates!.map(write)).toEqual(inOrder);
});

test('a select in a list row takes its value last too', async () => {
	const { protocolView } = await compileTsrxModule({
		filename: 'src/rows.tsui',
		source: `import { state } from '@markless/core';
export default function Rows() @{
	const people = state([{ id: 1, name: 'Ann' }]);
	<ul onClick={() => (people[0].name = 'Eva')}>@for (const { id, name } of people; key id) { <li>${values}</li> }</ul>
}`,
		symbols: [],
	});
	const template = protocolView.keyedRepeats![0]!.rowTemplate!;
	expect(template.attributeSlots!.map(({ name, path }) => `${name} ${path.join('.')}`).at(-1)).toBe('value 0.0');
});
