import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A page's path comes from the router, which renders a page anew for a new path.
// Rows that read only the path (through computeds) and their own items can never
// change in the browser, so their record ships no row markup and the page demands
// no row-building runtime. Rows over the query can: a query-only navigation
// updates the page in place.
const SERVER_RENDER = ['web/fns/html', 'web/fns/ssr', 'web/fns/ssr-data', 'web/fns/state'];

async function compile(source: string, routeRoot: boolean) {
	const result = await compileTsrxModule({
		filename: 'pages/index.tsui',
		source,
		symbols: [],
		...(routeRoot ? { routeRoot: true } : {}),
	});
	const repeat = result.protocolView.keyedRepeats?.[0];
	const demand = result.runtimeDemandMap.payloadRecords.find(
		(record) => record.kind === 'keyed-repeat',
	);
	return { repeat, demand: demand?.runtimeModuleIds ?? [] };
}

const fromProps = `import { computed, state } from '@markless/core';

export default function Page({ url }) @{
	let picked = state('');
	const items = computed(() => url.pathname.split('/').map((part) => ({ id: part, label: part.toUpperCase() })));
	<main>
		<p>{picked}</p>
		<ul>
			@for (const item of items; key item.id) {
				<li onClick={() => (picked = item.id)}>{item.label}</li>
			} @empty {
				<li>none</li>
			}
		</ul>
	</main>
}
`;

test("rows over a page root's props are fixed: no row markup and no row-building demand", async () => {
	const { repeat, demand } = await compile(fromProps, true);
	expect(repeat).toMatchObject({ fixed: true });
	expect(repeat).not.toHaveProperty('rowTemplate');
	expect(repeat).not.toHaveProperty('emptyArm');
	expect(repeat?.rowEvents).toHaveLength(1);
	expect(demand).not.toContain('web/fns/row-mint');
	expect(demand).not.toContain('web/fns/ssr');
});

test('the same rows on a module that may be rendered as a child keep their row markup', async () => {
	const { repeat, demand } = await compile(fromProps, false);
	expect(repeat).not.toHaveProperty('fixed');
	expect(repeat).toHaveProperty('rowTemplate');
	expect(demand).toContain('web/fns/row-mint');
	expect(demand.filter((id) => SERVER_RENDER.includes(id))).toEqual([]);
});

test('a row that is a component still asks for the code that renders one', async () => {
	const { repeat, demand } = await compile(
		`import { state } from '@markless/core';

function Item({ label }) @{
	<li>{label}</li>
}

export default function Page() @{
	let items = state([{ id: 'a', label: 'A' }]);
	<main>
		<button onClick={() => (items = [...items, { id: 'b', label: 'B' }])}>Add</button>
		<ul>
			@for (const item of items; key item.id) {
				<Item label={item.label} />
			}
		</ul>
	</main>
}
`,
		true,
	);
	expect(repeat).toHaveProperty('rowComponent');
	expect(demand).toEqual(expect.arrayContaining(['web/fns/row-component-mint', 'web/fns/ssr']));
	expect(demand).not.toContain('web/fns/ssr-compose');
});

test("rows over a page root's query keep their row markup: a query-only navigation changes them in place", async () => {
	const overQuery = fromProps.replace("url.pathname.split('/')", "url.search.split('&')");
	const { repeat, demand } = await compile(overQuery, true);
	expect(repeat).not.toHaveProperty('fixed');
	expect(repeat).toHaveProperty('rowTemplate');
	expect(demand).toContain('web/fns/row-mint');
});

test('rows over page state, or rows that show page state, can change', async () => {
	const overState = fromProps.replace(
		"const items = computed(() => url.pathname.split('/')",
		"const items = computed(() => (picked + url.pathname).split('/')",
	);
	expect((await compile(overState, true)).repeat).not.toHaveProperty('fixed');
	const showsState = fromProps.replace(
		'<li onClick={() => (picked = item.id)}>{item.label}</li>',
		'<li class={picked} onClick={() => (picked = item.id)}>{item.label}</li>',
	);
	expect((await compile(showsState, true)).repeat).not.toHaveProperty('fixed');
});

test("rows over an async value inside its own @try are not fixed, so a re-ask updates the block in place", async () => {
	const fromAsync = `import { computed } from '@markless/core';
import { loadItems } from './items.ts';

export default function Page() @{
	const items = computed(async () => await loadItems());
	<main>
		@try {
			<ul>
				@for (const item of items; key item.id) {
					<li>{item.label}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;
	const result = await compileTsrxModule({ filename: 'pages/index.tsui', source: fromAsync, symbols: [], routeRoot: true });
	expect(result.protocolView.keyedRepeats?.[0]).not.toHaveProperty('fixed');
	expect(result.protocolView.keyedRepeats?.[0]).toHaveProperty('rowTemplate');
	expect(result.protocolView.asyncBoundaries[0]).not.toHaveProperty('rerendersOnRefresh');
});
