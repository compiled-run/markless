import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { renderPrerenderDataSurface } from '../../web/src/prerender/evaluator.ts';

test.each([
	{ name: 'Badge', prop: 'caption', first: 'label', second: 'hidden', tag: 'img' },
	{ name: 'Panel', prop: 'description', first: 'text', second: 'quiet', tag: 'section' },
])(
	'client residue preserves $name local dependencies per render',
	async ({ name, prop, first, second, tag }) => {
		const result = await compileTsrxModule({
			filename: `src/${name}.tsui`,
			source: `export function ${name}({ ${prop}, format }) @{
	const ${first} = format(${prop} ?? '');
	const ${second} = ${first} === '' ? 'true' : 'false';
	<${tag} title={${first}} aria-hidden={${second}} />
}`,
			symbols: [],
		});
		const source = result.publicRenderModule.componentDefinitions.find(
			(def) => def.name === name,
		)?.residueReaderSource;
		expect(typeof source).toBe('string');
		const reader = new Function(`return (${source});`)();
		let calls = 0;
		const props: Record<string, unknown> = {
			[prop]: 'Ready',
			format: (text: string) => {
				calls++;
				return text;
			},
		};
		const context = { read: (key: string) => props[key.slice(5)] };
		expect(reader({ source: first }, context)).toBe('Ready');
		expect(reader({ source: second }, context)).toBe('false');
		expect(calls).toBe(1);
		const another = {
			read: (key: string) => (key === `prop:${prop}` ? '' : props[key.slice(5)]),
		};
		expect(reader({ source: second }, another)).toBe('true');
		expect(calls).toBe(2);
	},
);

test.each(['export function Counter()', 'export const Counter = () =>'])(
	'`%s` reads its state from the page, not from the initial value',
	async (head) => {
		const result = await compileTsrxModule({
			filename: 'src/Counter.tsui',
			source: `import { state } from '@markless/core';
${head} @{
	const count = state(1);
	const step = Math.max(count, 3);
	<div><button onClick={() => { count++; }}>Add</button>@if (count + step > 5) { <p>Many</p> }</div>
}`,
			symbols: [],
		});
		const definition = result.publicRenderModule.componentDefinitions.find(
			({ name }) => name === 'Counter',
		)!;
		const reader = new Function(`return (${definition.residueReaderSource});`)();
		const countId = result.semanticGraph.graphBindings.find(({ name }) => name === 'count')!.id;
		const context = (count: number) => ({
			read: (id: string) => (id === countId ? count : undefined),
		});
		expect(reader({ source: 'count + step > 5' }, context(1))).toBe(false);
		expect(reader({ source: 'count + step > 5' }, context(4))).toBe(true);
	},
);

test('client render evaluates local and nested repeat collections', async () => {
	const result = await compileTsrxModule({
		filename: '/groups.tsui',
		source: `export function Groups({ groups }) @{
			const sections = groups.map(group => ({ ...group, title: group.title.toUpperCase() }));
			<section>@for (const section of sections; key section.title) {
				<div><h2>{section.title}</h2>@for (const entry of section.entries; key entry) {<b>{entry}</b>}</div>
			}</section>
		}`,
		symbols: [],
	});
	const definition = result.publicRenderModule.componentDefinitions.find(
		(definition) => definition.name === 'Groups',
	)!;
	const surface = {
		rootComponentName: 'Groups',
		renderData: result.renderData,
		components: {
			Groups: {
				...definition,
				readResidue: definition.residueReaderSource
					? new Function(`return (${definition.residueReaderSource})`)()
					: undefined,
			},
		},
		imports: {},
	};
	const rendered = await renderPrerenderDataSurface(surface as never, async () => undefined, {
		groups: [
			{ title: 'first', entries: ['Alpha', 'Beta'] },
			{ title: 'next', entries: ['Gamma'] },
		],
	});
	for (const text of ['FIRST', 'Alpha', 'Beta', 'NEXT', 'Gamma'])
		expect(rendered.html).toContain(text);
});

test.each([
	{ component: 'Panel', property: 'id', tag: 'p' },
	{ component: 'Card', property: 'caption', tag: 'aside' },
])(
	'client $component state initializers share component-local derived objects',
	async ({ component, property, tag }) => {
		const result = await compileTsrxModule({
			filename: '/state-local.tsui',
			source: `import { state } from '@markless/core';
		export function ${component}({ label, format }) @{
			const model = { selected: { ${property}: format(label) } };
			let selection = state({ ${property}: model.selected.${property} });
			let copy = state(model.selected.${property});
			const summary = selection.${property} + '!';
			<${tag} title={summary}>{selection.${property}} {copy}</${tag}>
		}`,
			symbols: [],
		});
		const definition = result.publicRenderModule.componentDefinitions.find(
			(definition) => definition.name === component,
		)!;
		const surface = {
			rootComponentName: component,
			renderData: result.renderData,
			components: {
				[component]: {
					...definition,
					readResidue: definition.residueReaderSource
						? new Function(`return (${definition.residueReaderSource})`)()
						: undefined,
				},
			},
			imports: {},
		};
		let calls = 0;
		const rendered = await renderPrerenderDataSurface(
			surface as never,
			async (id) => {
				const module = result.symbolModules.modules.find(
					(module) => module.symbolId === id,
				)!;
				return new Function(
					`${module.source.replace(/export /g, '')}; return ${module.exportName};`,
				)();
			},
			{
				label: 'ready',
				format: (label: string) => {
					calls++;
					return label.toUpperCase();
				},
			},
		);
		expect(rendered.html).toContain('READY');
		expect(rendered.html).toContain('title="READY!"');
		expect(calls).toBe(1);
	},
);

test.each([
	{ name: 'Vote', fn: 'lead', list: 'options', item: 'o', field: 'votes' },
	{ name: 'Board', fn: 'topScorer', list: 'players', item: 'p', field: 'points' },
])(
	'a $name row calling $fn(), a function its component declares, reads it in the client reader',
	async ({ name, fn, list, item, field }) => {
		const result = await compileTsrxModule({
			filename: `src/${name}.tsui`,
			source: `import { state } from '@markless/core';
export function ${name}() @{
	let ${list} = state([{ id: 'a', ${field}: 1 }, { id: 'b', ${field}: 3 }]);
	function ${fn}() {
		let best = '';
		let most = -1;
		for (const each of ${list}) if (each.${field} > most) { most = each.${field}; best = each.id; }
		return best;
	}
	<ul>@for (const ${item} of ${list}; key ${item}.id) {
		<li>{${item}.id === ${fn}() ? 'top' : 'rest'}</li>
	}</ul>
}`,
			symbols: [],
		});
		const definition = result.publicRenderModule.componentDefinitions.find(
			(def) => def.name === name,
		)!;
		const reader = new Function(`return (${definition.residueReaderSource as string});`)();
		const items = [
			{ id: 'a', [field]: 1 },
			{ id: 'b', [field]: 3 },
		];
		const source = `${item}.id === ${fn}() ? 'top' : 'rest'`;
		const context = (index: number) => ({
			read: (id: string) => (id === `state:${list}` ? items : undefined),
			repeatItem: items[index],
			repeatIndex: index,
		});
		expect(reader({ source }, context(0))).toBe('rest');
		expect(reader({ source }, context(1))).toBe('top');
	},
);

test('names taken out of one call share one run of it in each render', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Pair.tsui',
		source: `export function Pair({ make }) @{
	const [first, { at: second = 4 }, ...rest] = make();
	<p title={first}>{second}{first + second}{rest.length}</p>
}`,
		symbols: [],
	});
	const source = result.publicRenderModule.componentDefinitions[0]?.residueReaderSource;
	const reader = new Function(`return (${source});`)();
	let calls = 0;
	const make = () => [++calls, {}, 'a', 'b'];
	const context = () => ({ read: () => make });
	const page = context();
	expect(['first', 'second', 'first + second', 'rest.length'].map((read) => reader({ source: read }, page))).toEqual([1, 4, 5, 2]);
	expect(calls).toBe(1);
	expect(reader({ source: 'first' }, context())).toBe(2);
});

async function readerOf(body: string, element: string, head = '') {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `${head}export function Page({ make }) @{\n${body}\n<p>${element}</p>\n}`,
		symbols: [],
	});
	return result.publicRenderModule.componentDefinitions[0]?.residueReaderSource ?? '';
}

test('statements that change a shown variable run once in each render, in their order', async () => {
	const source = await readerOf(
		'let total = 1; const first = total; total += make(); const list = []; list.push(total); list.push(first);',
		'{total}{list.length}{first}',
	);
	const reader = new Function(`return (${source});`)();
	let calls = 0;
	const context = () => ({ read: () => () => ++calls });
	const page = context();
	expect(['total', 'list.length', 'first'].map((read) => reader({ source: read }, page))).toEqual([2, 2, 1]);
	expect(calls).toBe(1);
	expect(reader({ source: 'total' }, context())).toBe(3);
});

test.each([
	['nothing shown depends on it', 'const name = make(); const seen = []; seen.push(name);', '{name}', ''],
	['it only reads', 'const list = [2, 1]; list.join(); console.log(list);', '{list.length}', ''],
	['a sorted list came from elsewhere', 'const list = make().sort(); list.reverse();', '{list.length}', ''],
	['the value was made elsewhere', 'const look = make(); look.name = "ink"; look.list.push(1);', '{look.name}', ''],
	['it belongs to state', 'const box = state({ a: 1 }); const { a } = box; const own = make();', '{own}', "import { state } from '@markless/core';\n"],
])('the browser runs no statement when %s', async (_why, body, element, head) => {
	expect(await readerOf(body, element, head)).not.toContain('marklessScript');
});
