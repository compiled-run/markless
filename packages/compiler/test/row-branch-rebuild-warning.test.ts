import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const CODE = 'MARKLESS_ROW_BRANCH_REBUILDS_ROW';

const parts = `
function Counter() @{
	let count = state(0);
	<button onClick={() => count++}>{count}</button>
}

function Frame() @{
	<div><Counter /></div>
}

function Label({ text }) @{
	<b>{text}</b>
}

function Details({ person }) @{
	<div>@if (person.open) { <em>details</em> }</div>
}
`;

async function warnings(row: string, list = 'people') {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { state } from '@markless/core';

const FIXED = [{ id: 1, name: 'Ann', open: false }];
${parts}
export function Page() @{
	let people = state([{ id: 1, name: 'Ann', open: false }]);
	let all = state(false);
	let chosen = state(1);
	<ul onClick={() => { people = people.map((person) => ({ ...person, open: !person.open })); all = !all; }}>
		@for (const person of ${list}; key person.id) {
			${row}
		}
	</ul>
}
`,
		symbols: [],
	});
	return result.publicRenderPlan.diagnostics.filter((diagnostic) => diagnostic.code === CODE);
}

test('an @if the row item decides, beside a component with state, warns and names a way around it', async () => {
	const [warning, ...more] = await warnings('<li><input /><Counter />@if (person.open) { <em>details</em> }</li>');
	expect(more).toEqual([]);
	expect(warning).toMatchObject({
		severity: 'warning',
		title: 'This @if in a @for row resets the rest of the row',
		message:
			'When person.open changes, the browser builds this whole row over person again, not only the @if. <Counter> in the same row starts over: its state is lost, and so is text typed into the row.',
		suggestions: [
			{
				message:
					'Move the @if into a component of its own, and render that component in its place with person as a prop.',
			},
		],
	});
});

test.each([
	['state in a component the one beside it renders', '<li><Frame />@if (person.open) { <em>details</em> }</li>'],
	['an @switch', "<li><Counter />@switch (person.name) { @case 'Ann': { <em>a</em> } @default: { <em>b</em> } }</li>"],
	['an @else if the item decides', '<li><Counter />@if (all) { <em>a</em> } @else if (person.open) { <em>b</em> }</li>'],
	['an @if inside another one', '<li><Counter />@if (all) { <p>@if (person.open) { <em>details</em> }</p> }</li>'],
	['the item beside page state', '<li><Counter />@if (all && person.open) { <em>details</em> }</li>'],
	['state in the arm of another @if', '<li>@if (person.name) { <Counter /> }@if (person.open) { <em>details</em> }</li>'],
])('%s warns', async (_, row) => {
	expect(await warnings(row)).toHaveLength(1);
});

test.each([
	['no component with state', '<li><Label text={person.name} />@if (person.open) { <em>details</em> }</li>'],
	['the @if in a component of its own', '<li><Counter /><Details person={person} /></li>'],
	['state only in the @if itself', '<li><Label text={person.name} />@if (person.open) { <Counter /> }</li>'],
	['the key alone, compared with page state', '<li><Counter />@if (person.id === chosen) { <em>details</em> }</li>'],
	['a test the row does not decide', '<li><Counter />@if (all) { <em>details</em> }</li>'],
])('%s says nothing', async (_, row) => {
	expect(await warnings(row)).toEqual([]);
});

test('a list nothing can change says nothing', async () => {
	expect(await warnings('<li><Counter />@if (person.open) { <em>details</em> }</li>', 'FIXED')).toEqual([]);
});
