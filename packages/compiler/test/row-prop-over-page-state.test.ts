import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { NATIVE_FACT_COLLECTORS } from '../src/native.ts';
import { buildSemanticGraph } from '../src/passes/semantic-graph/index.ts';

// A value a row hands its component that mixes the row's item with outside state: the list's record says what redraws the row.

const page = (row: string, child = '<b>{name}{on ? "*" : ""}</b>') => `import { state } from '@markless/core';
import { labels } from './labels.ts';
function Row({ on, name }) @{ ${child} }
export function Panel({ chosen }) @{
	let items = state([{ id: 1, name: 'a' }, { id: 2, name: 'b' }]);
	let selectedId = state(1);
	let picked = state([1]);
	const fixed = 2;
	const isPicked = (id) => picked.includes(id);
	<main>
		<button onClick={() => { selectedId = 2; picked = [2]; items = [...items]; }}>pick</button>
		@for (const item of items; key item.id) { ${row} }
	</main>
}`;

async function compile(source: string) {
	const compiled = await compileTsrxModule({ filename: 'src/Page.tsui', symbols: [], source });
	return {
		slots: compiled.protocolView.keyedRepeats?.[0]?.rowTemplate?.propSlots?.map(({ source, reads }) => [
			source,
			reads.map(({ graphNodeId }) => graphNodeId),
		]),
		demanded: compiled.runtimeDemandMap?.rowPropValues,
		errors: collectTsrxModuleDiagnostics(compiled).flatMap(({ code, severity }) => (severity === 'error' ? [code] : [])),
	};
}

for (const [value, reads] of [
	['selectedId === item.id', ['state:selectedId']],
	['isPicked(item.id)', ['state:picked']],
	['selectedId === item.id && picked.length > 0', ['state:selectedId', 'state:picked']],
	['chosen === item.id', ['prop:props']],
] as const)
	for (const row of [`<Row on={${value}} name={item.name} />`, `<li><Row on={${value}} name={item.name} /></li>`])
		test(`${row} names what redraws the row`, async () => {
			expect(await compile(page(row))).toEqual({ slots: [[value, reads]], demanded: true, errors: [] });
		});

test('a value only the row, a constant or an import decides names nothing and ships no runtime for it', async () => {
	for (const value of ['item.id === 2', 'item.id === fixed', 'labels[item.id]'])
		expect(await compile(page(`<Row on={${value}} name={item.name} />`))).toEqual({
			slots: undefined,
			demanded: undefined,
			errors: [],
		});
});

test('two components handed the same value name it once', async () => {
	const row = '<li><Row on={selectedId === item.id} name="x" /><Row on={selectedId === item.id} name="y" /></li>';
	expect((await compile(page(row))).slots).toEqual([['selectedId === item.id', ['state:selectedId']]]);
});

test('a native build has no row to redraw, so the value stops the build', async () => {
	const { diagnostics } = await buildSemanticGraph({
		filename: 'src/Page.tsui',
		source: page('<Row on={selectedId === item.id} name={item.name} />'),
		nativeFacts: NATIVE_FACT_COLLECTORS,
	});
	expect(diagnostics.map(({ code }) => code)).toEqual(['MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED']);
});
