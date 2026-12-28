import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// Text between a component's tags has no element of its own, so a list's record names what it reads and the row is drawn again.

async function compile(row: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/page.tsui',
		source: `import { state } from '@markless/core';
function Show({ children }: { children?: unknown }) @{ <b>{children}</b> }
export default function Page() @{
	let items = state([{ id: 1, name: 'x' }]);
	let name = state('Ann');
	const fixed = 'fixed';
	<main>
		<button onClick={() => { name = 'Bob'; items = [...items, { id: 2, name: 'y' }]; }}>go</button>
		<ul>@for (const item of items; key item.id) { <li>${row}</li> }</ul>
	</main>
}`,
		symbols: [],
	});
	const { keyedRepeats, branches } = compiled.protocolView;
	return {
		codes: collectTsrxModuleDiagnostics(compiled).map(({ code }) => code),
		follows: keyedRepeats?.[0]?.rowTemplate?.propSlots?.map(({ source }) => source),
		armReads: branches?.flatMap((branch) => branch.contentReads?.map(({ source }) => source) ?? []) ?? [],
	};
}

test.each([
	['<Show>{name}</Show>', ['name']],
	['<Show>hi {name}!</Show>', ['name']],
	['<Show>{name + item.name}</Show>', ['name + item.name']],
	['<Show><u>{name + item.name}</u></Show>', ['name + item.name']],
	['<Show><Show>{name}</Show></Show>', ['name']],
	['@if (item.id > 0) { <Show>{name}</Show> }', ['name']],
])('%s is followed by its row', async (row, follows) => {
	expect(await compile(row)).toEqual({ codes: [], follows, armReads: [] });
});

test.each(['<Show>{item.name}</Show>', '<Show>{fixed}</Show>', '<Show><u>{name}</u></Show>'])(
	'%s needs nothing from its row',
	async (row) => {
		expect(await compile(row)).toEqual({ codes: [], follows: undefined, armReads: [] });
	},
);
