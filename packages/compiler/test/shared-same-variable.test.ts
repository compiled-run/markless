import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const store = (name: string) => `export const ${name} = shared(() => {
	const box = state({ n: 0 });
	return { ...box, add(by: number) { box.n = box.n + by; } };
});`;
const core = `import { shared, state } from '@markless/core';`;

type Compiled = Awaited<ReturnType<typeof compileTsrxModulesWithInterfaces>>[number];

// Runs every handler that uses a store, in file order; answers the number each one left in each store.
async function press({ symbolModules }: Compiled): Promise<Record<string, number>[]> {
	const handlers = symbolModules.modules.filter(
		({ kind, source }) =>
			['event-handler', 'behavior', 'callback-prop'].includes(kind) &&
			source.includes('shared:'),
	);
	return Promise.all(
		handlers.map(async ({ source }) => {
			const module: Record<string, unknown> = await import(
				`data:text/javascript,${encodeURIComponent(source)}`
			);
			const code = Object.values(module).find((value) => typeof value === 'function');
			const written: Record<string, number> = {};
			const name = (id: string) => /#(\w+)\//.exec(id)![1]!;
			await (code as (context: object) => unknown)({
				event: {},
				element: {},
				args: [],
				locals: {},
				graph: {
					read: () => 0,
					write: (to: { graphNodeId: string; value: number }) => {
						written[name(to.graphNodeId)] = to.value;
					},
					update: (to: { graphNodeId: string; update: (value: number) => number }) => {
						written[name(to.graphNodeId)] = to.update(0);
					},
				},
			});
			return written;
		}),
	);
}

// [where the method is called, the first component, the second component]
const places: ReadonlyArray<readonly [string, (by: number) => readonly [string, string]]> = [
	['onClick', (by) => ['', `<button onClick={() => held.add(${by})}>x</button>`]],
	['attach', (by) => ['', `<i attach={() => { held.add(${by}); }}>x</i>`]],
	['a callback prop', (by) => ['', `<Child onPick={() => held.add(${by})} />`]],
	[
		'a function of the component',
		(by) => [
			`function go() { held.add(${by}); }`,
			'<button onClick={() => { go(); }}>x</button>',
		],
	],
	[
		'a handler named by itself',
		(by) => [`function go() { held.add(${by}); }`, '<button onClick={go}>x</button>'],
	],
	[
		'a row',
		(by) => [
			'const rows = [1];',
			`<ul>@for (const row of rows; key row) { <li><button onClick={() => held.add(${by})}>x</button></li> }</ul>`,
		],
	],
];

const page = (head: string, first: string, second: string, place: (typeof places)[number][1]) => {
	const [[ownBody, own], [otherBody, other]] = [place(1), place(2)];
	return `${head}
function Child({ onPick }: { onPick: () => void }) @{ <button onClick={() => onPick()}>c</button> }
export function Other() @{ const held = ${second}(); ${otherBody} ${other} }
export default function Page() @{ const held = ${first}(); ${ownBody} <main>${own}<Other /></main> }`;
};

test.each(places)(
	'two components that name two shared states alike each call their own method: %s',
	async (_, place) => {
		const [compiled] = await compileTsrxModulesWithInterfaces([
			{
				filename: 'src/Page.tsui',
				source: page(`${core}\n${store('one')}\n${store('two')}`, 'one', 'two', place),
			},
		]);
		expect(
			collectTsrxModuleDiagnostics(compiled!).filter(({ severity }) => severity === 'error'),
		).toEqual([]);
		expect(await press(compiled!)).toEqual([{ two: 2 }, { one: 1 }]);
	},
);

test.each(places)('the same with shared states from two other files: %s', async (_, place) => {
	const compiled = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/one.tsui',
			source: `${core}\n${store('one')}`,
			importSource: './one.tsui',
		},
		{
			filename: 'src/two.tsui',
			source: `${core}\n${store('two')}`,
			importSource: './two.tsui',
		},
		{
			filename: 'src/Page.tsui',
			source: page(
				`import { one } from './one.tsui';\nimport { two } from './two.tsui';`,
				'one',
				'two',
				place,
			),
		},
	]);
	expect(await press(compiled.at(-1)!)).toEqual([{ two: 2 }, { one: 1 }]);
});

test('a variable named like an imported shared state that another component uses by its own name', async () => {
	const compiled = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/one.tsui',
			source: `${core}\n${store('one')}`,
			importSource: './one.tsui',
		},
		{
			filename: 'src/Page.tsui',
			source: `${core}
import { one } from './one.tsui';
${store('two')}
export function Other() @{ const one = two(); <button onClick={() => one.add(2)}>x</button> }
export default function Page() @{ <main><button onClick={() => one.add(1)}>x</button><Other /></main> }`,
		},
	]);
	expect(await press(compiled.at(-1)!)).toEqual([{ two: 2 }, { one: 1 }]);
});

test('a list that names its shared state like the component calls its own method', async () => {
	const [compiled] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/Page.tsui',
			source: `${core}\n${store('one')}\n${store('two')}
export default function Page() @{
	const held = one();
	const rows = [1];
	<main>
		<button onClick={() => held.add(1)}>x</button>
		<ul>@for (const row of rows; key row) { const held = two(); <li><button onClick={() => held.add(2)}>x</button></li> }</ul>
	</main>
}`,
		},
	]);
	expect(await press(compiled!)).toEqual([{ one: 1 }, { two: 2 }]);
});
