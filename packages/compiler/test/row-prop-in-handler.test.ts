import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A handler of a row's component that reads a value its row works out gets it from a function planned for that value.

const own = `<button aria-pressed={on} onClick={() => onPick(on)}>x</button>`;
const shownOnly = `<button aria-pressed={on} onClick={() => onPick(1)}>x</button>`;

async function compile(value: string, row = own, imported = false) {
	const component = `function Row({ on, onPick }) @{ ${row} }`;
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/row.tsui',
			importSource: './row.tsui',
			source: `export default ${component}`,
		},
		{
			filename: 'src/page.tsui',
			source: `import { state } from '@markless/core';
${imported ? "import Row from './row.tsui';" : component}
export default function Page() @{
	let selectedId = state(1);
	let picked = state([1]);
	let said = state(null);
	let items = state([{ id: 1 }, { id: 2 }]);
	let drawn = 0;
	drawn += 1;
	const isPicked = (id) => picked.includes(id);
	<main>
		<button onClick={() => { selectedId = 2; picked = [2]; items = [...items]; }}>pick {String(said)}</button>
		@for (const item of items; index at; key item.id) { <Row on={${value}} onPick={(on) => { said = on; }} /> }
	</main>
}`,
		},
	]);
	const page = results.at(-1)!;
	return {
		errors: results.flatMap((result) =>
			collectTsrxModuleDiagnostics(result).flatMap(({ code, severity }) => (severity === 'error' ? [code] : [])),
		),
		planned: page.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'callback-prop' && symbol.answersValue
				? [[symbol.source, (symbol.reads ?? []).map(({ graphNodeId }) => graphNodeId)]]
				: [],
		),
	};
}

for (const [value, source, reads] of [
	['selectedId === item.id', '() => (selectedId === item.id)', ['state:selectedId']],
	['isPicked(item.id)', '() => (((id) => picked.includes(id))(item.id))', ['state:picked']],
	['{ at, on: selectedId === item.id }', '() => ({ at, on: selectedId === item.id })', ['state:selectedId']],
	['item.id * 10', '() => (item.id * 10)', []],
] as const)
	test(`a handler reads on={${value}} through a function of its own`, async () => {
		expect(await compile(value)).toEqual({ errors: [], planned: [[source, reads]] });
	});

test('a handler of an imported component is given the same function', async () => {
	expect((await compile('selectedId === item.id', own, true)).planned).toEqual((await compile('selectedId === item.id')).planned);
});

test('a value no handler reads, or one that is state or a plain field already, plans nothing', async () => {
	expect((await compile('selectedId === item.id', shownOnly)).planned).toEqual([]);
	for (const value of ['item.id', 'selectedId', '1'])
		expect(await compile(value)).toEqual({ errors: [], planned: [] });
});

test('a value the browser cannot work out still stops the build', async () => {
	expect(await compile('item.id + drawn')).toEqual({ errors: ['MARKLESS_CAPTURE_OPAQUE_PROP'], planned: [] });
});
