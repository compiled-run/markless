import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const core = `import { shared, state } from '@markless/core';`;
const store = `export const store = shared(() => {
	const box = state({ n: 0, last: null as unknown });
	return {
		...box,
		add() { box.n = box.n + 1; },
		keep(given: unknown) { box.last = given; },
		async later() { await 1; box.n = box.n + 1; },
	};
});`;
const child = `function Child(props: { onClick: () => void }) @{ <button {...props}>c</button> }`;

// Runs each handler that uses the store; answers what each wrote, by field.
async function press(main: string, body: string, imported: boolean) {
	const page = `export default function Page() @{ ${body} <main>${main}</main> }`;
	const compiled = await compileTsrxModulesWithInterfaces(
		imported
			? [
					{
						filename: 'src/store.tsui',
						source: `${core}\n${store}`,
						importSource: './store.tsui',
					},
					{
						filename: 'src/Page.tsui',
						source: `import { store } from './store.tsui';\n${child}\n${page}`,
					},
				]
			: [{ filename: 'src/Page.tsui', source: `${core}\n${store}\n${child}\n${page}` }],
	);
	const { symbolModules } = compiled.at(-1)!;
	expect(
		collectTsrxModuleDiagnostics(compiled.at(-1)!).filter(
			({ severity }) => severity === 'error',
		),
	).toEqual([]);
	const handlers = symbolModules.modules.filter(({ kind }) =>
		['event-handler', 'behavior', 'callback-prop'].includes(kind),
	);
	return Promise.all(
		handlers.map(async ({ source }) => {
			const loadable = source.replaceAll(
				/@markless\/web\/fns\/([\w-]+)/g,
				(_, name: string) => new URL(`../../web/src/fns/${name}.ts`, import.meta.url).href,
			);
			const module: Record<string, unknown> = await import(
				`data:text/javascript,${encodeURIComponent(loadable)}`
			);
			const code = Object.values(module).find((value) => typeof value === 'function');
			const wrote: Record<string, unknown> = {};
			await (code as (context: object) => unknown)({
				event: 'the event',
				args: ['the event'],
				element: 'the element',
				locals: {},
				graph: {
					read: () => 0,
					write: (to: { path: string[]; value: unknown }) => {
						wrote[to.path.join('.')] = to.value;
					},
					update: (to: { path: string[]; update: (value: unknown) => unknown }) => {
						wrote[to.path.join('.')] = to.update(0);
					},
				},
			});
			return wrote;
		}),
	);
}

const held = 'const held = store();';

// [the form, the markup, the component body, what each handler writes]
const forms: ReadonlyArray<
	readonly [string, string, string, ReadonlyArray<Record<string, unknown>>]
> = [
	['a method', '<button onClick={held.add}>x</button>', held, [{ n: 1 }]],
	[
		'a method that takes the event',
		'<button onClick={held.keep}>x</button>',
		held,
		[{ last: 'the event' }],
	],
	['an async method', '<button onClick={held.later}>x</button>', held, [{ n: 1 }]],
	['a method in brackets', `<button onClick={held['add']}>x</button>`, held, [{ n: 1 }]],
	[
		'a method with a type',
		'<button onClick={held.add as () => void}>x</button>',
		held,
		[{ n: 1 }],
	],
	[
		'a const that holds it',
		'<button onClick={go}>x</button>',
		`${held} const go = held.add;`,
		[{ n: 1 }],
	],
	['the shared state itself', '<button onClick={store.add}>x</button>', '', [{ n: 1 }]],
	[
		'a method in a row',
		'<ul>@for (const row of [1]; key row) { <li><button onClick={held.add}>x</button></li> }</ul>',
		held,
		[{ n: 1 }],
	],
	['attach', '<i attach={held.keep}>x</i>', held, [{ last: 'the element' }]],
	['a component that spreads it', '<Child onClick={held.keep} />', held, [{ last: 'the event' }]],
];

test.each([false, true].flatMap((imported) => forms.map((form) => [imported, ...form] as const)))(
	'a method of a shared state named without a call runs (from another file: %s): %s',
	async (imported, _, main, body, wrote) => {
		expect(await press(main, body, imported)).toEqual(wrote);
	},
);

test('each method in a list of handlers runs', async () => {
	const { source } = (
		await compileTsrxModulesWithInterfaces([
			{
				filename: 'src/Page.tsui',
				source: `${core}\n${store}\nexport default function Page() @{ ${held} <button onClick={[held.add, held.keep]}>x</button> }`,
			},
		])
	)[0]!.symbolModules.modules.filter(({ kind }) => kind === 'event-handler')[1]!;
	expect(source).toContain('"last"');
});

test('a field that is no method is left as it was', async () => {
	expect(await press('<button onClick={held.n}>x</button>', held, false)).toEqual([{}]);
});
