import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A component that hands a row's values to a child composes its rows with the step that
// lets the child's own @if follow them; every other component names none of it.
async function compile(row: string) {
	const result = await compileTsrxModule({
		filename: '/w/src/list.tsrx',
		source: `
import { state } from '@markless/core';

function Entry({ label }) @{
	let open = state(false);
	<li onClick={() => (open = !open)}>@if (open) { <b>{label}</b> }</li>
}
export default function List() @{
	let word = state('w');
	let rows = state([{ id: 'a' }]);
	<ul onClick={() => { word = 'x'; rows = []; }}>@for (const row of rows; key row.id) { ${row} }</ul>
}
`,
		symbols: [],
	});
	const { componentDefinitions, ssrModuleSource } = result.publicRenderModule;
	return {
		passes: componentDefinitions.filter((entry) => entry.passesRowValues).map((entry) => entry.name),
		ssr: ssrModuleSource,
	};
}

test.each(['<Entry label={row.id} />', '<li><Entry label={row.id} /></li>', '<Entry label={row} />'])(
	'%s composes its rows to follow their values',
	async (row) => {
		const compiled = await compile(row);
		expect(compiled.passes).toEqual(['List']);
		expect(compiled.ssr).toContain('marklessSsrFollowRowValues(marklessSsrComposeView(');
		expect(compiled.ssr).toContain("from '@markless/web/fns/row-value-arms'");
	},
);

test.each(['<Entry label="fixed" />', '<Entry label={word} />', '<li>{row.id}</li>'])(
	'%s names no such step',
	async (row) => {
		const compiled = await compile(row);
		expect(compiled.passes).toEqual([]);
		expect(compiled.ssr).not.toContain('row-value-arms');
	},
);
