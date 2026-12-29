import { expect, test } from 'vitest';
import { createRuntimeGraph } from '../../runtime/src/index.ts';
import { transformTsrxModule } from '../src/transform.ts';
import { marklessRowHandsBack } from '../../web/src/fns/row-hands-back.ts';
import * as handedMint from '../../web/src/fns/row-handed-mint.ts';
import { wireKeyedRepeats } from '../../web/src/resume-keyed-repeats.ts';

const LOADED = 'fns/row-handed-mint';
const FIELD = `export function Field({ value, onText }: { value: string; onText: (text: string) => void }) @{
	<input value={value} onInput={(event) => onText(event.currentTarget.value)} />
}`;
const list = (onText: string) => `import { state } from '@markless/core';
${FIELD}
export function List() @{
	let rows = state([{ id: 'one', value: '' }]);
	<ul>@for (const row of rows; key row.id) { <li><Field value={row.value} onText={(text) => { ${onText} }} /></li> }</ul>
}`;

async function built(filename: string, source: string, importedModuleInterfaces = {}) {
	const { virtualModules, moduleGraphInterface } = await transformTsrxModule({ filename, source, environment: 'client', importedModuleInterfaces });
	return { sources: virtualModules.map((module) => module.source), moduleGraphInterface };
}

const installs = ({ sources }: Awaited<ReturnType<typeof built>>) => sources.filter((source) => source.includes('__marklessRowMint'));

test('only a page with a row whose callback may refuse a change loads what hands the props back, also through an import', async () => {
	const page = `import { List } from './List.tsui';\nexport function Page() @{ <main><List /></main> }`;
	for (const [onText, loads] of [['row.value = text;', false], ['row.value = text.slice(0, 3);', true]] as const) {
		const own = await built('/app/List.tsui', list(onText));
		const linked = await built('/app/Page.tsui', page, { './List.tsui': own.moduleGraphInterface });
		for (const output of [own, linked]) {
			expect(installs(output).length).not.toBe(0);
			expect(installs(output).map((source) => source.includes(LOADED))).toEqual(installs(output).map(() => loads));
		}
	}
});

// The install as a page runs it, with the modules it imports handed in.
async function install(host: Record<string, any>, modules: Record<string, object>) {
	const source = installs(await built('/app/List.tsui', list('row.value = text.slice(0, 3);')))[0]!;
	const lines = source.split('\n').slice(source.split('\n').findIndex((line) => line.includes('"__marklessRowMint"')));
	const end = lines.findIndex((line) => line.endsWith('(globalThis.__marklessRowMint);'));
	const run = new Function('globalThis', 'load', lines.slice(0, end + 1).join('\n').replaceAll('import(', 'load('));
	return () => run(host, async (id: string) => modules[id]);
}

test("it stays around the page's row builder when a later page installs its own", async () => {
	const host: Record<string, any> = {};
	const run = await install(host, {
		'@markless/web/fns/row-arm-mint': { marklessRowArmMint: (...input: unknown[]) => ({ input }) },
		[`@markless/web/${LOADED}`]: { marklessRowHandedMint: (mint: object, ...input: unknown[]) => ({ mint, input }) },
	});
	run();
	run();
	host.__marklessRowMint = () => 'later';
	const load = host.__marklessRowMint;
	expect(load.components).toBe(true);
	expect(await load('data', 'graph', 'host')).toEqual({ mint: { input: ['data', 'graph', 'host'] }, input: ['data', 'graph', 'host'] });
});

const FIELD_ROW = {
	rootComponentName: 'Page',
	renderData: {
		root: { componentName: 'Page', templateId: 'page' },
		chunks: [
			{ id: 'page', kind: 'template', componentName: 'Page', statics: ['<ul></ul>'], hosts: [], slots: [] },
			{ id: 'field', kind: 'template', componentName: 'Field', statics: ['<input value="abc">'], hosts: [], slots: [] },
		],
		repeats: [],
		boundaries: [],
	},
	components: Object.fromEntries(
		['Page', 'Field'].map((name) => [
			name,
			{
				name,
				rootChunkId: name.toLowerCase(),
				hostNodeIds: [],
				state: { version: 1, cells: [], computed: [] },
				view: { version: 1, locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [], asyncBoundaries: [] },
				edges: name === 'Page' ? [{ id: 'edge:0', childComponentName: 'Field', hostPrefix: 'c0:', symbolPrefix: 'c0:', props: [] }] : [],
			},
		]),
	),
	imports: {},
};

test('a refused change is taken back by the pass that is written, however often the list drew before it', async () => {
	const input = (value: string): any => ({ nodeType: 1, tagName: 'INPUT', childNodes: [], value, isConnected: true, hasAttribute: () => true, matches: () => false });
	const field = input('abcd');
	field.contains = (node: object) => node === field;
	const ownerDocument = { createElement: () => ({ content: { childNodes: [input('abc')] } }) };
	const parent: any = { nodeType: 1, tagName: 'UL', childNodes: [field], ownerDocument };
	field.parentElement = parent;
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:rows', value: [{ id: 'one', value: 'abc' }] }] });
	const passes: string[] = [];
	const rows = () => {
		passes.push('drawn');
		return async () => void passes.push('written');
	};
	const run = await install(globalThis, { '@markless/web/fns/row-arm-mint': { marklessRowArmMint: () => ({ rows }) }, [`@markless/web/${LOADED}`]: handedMint });
	run();
	const repeat = { id: 'repeat:0', parentHostNodeId: 'h0', collectionGraphNodeId: 'state:rows', collectionPath: [], keyPath: ['id'], itemName: 'row', rowEvents: [], rowComponent: { componentName: 'Page', componentEdgeId: 'edge:0' } };
	const elementsByHostId = new Map([['h0', parent]]);
	const host = { runtimeInput: { loadSymbol: () => undefined }, elementsByHostId };
	await wireKeyedRepeats({ graph, view: { keyedRepeats: [repeat] }, elementsByHostId, events: {}, storeContainerSubscription: () => undefined, renderData: () => FIELD_ROW } as never, host as never);
	await new Promise((resolve) => setTimeout(resolve, 20));
	const handed = { itemName: 'row', instance: 'c0:', props: ['value'], copies: [] };
	// The first change waits for code to load; from the second on, every draw answers at once.
	for (const typed of ['abcd', 'abce']) {
		passes.length = 0;
		field.value = typed;
		const { graph: watched } = marklessRowHandsBack({ graph, element: field }, ['state:rows'], [], handed);
		watched.write({ graphNodeId: 'state:rows', path: ['0', 'value'], value: 'abc' });
		await graph.flush();
		await expect.poll(() => field.value).toBe('abc');
		expect(passes).toEqual(['drawn', 'drawn', 'written']);
	}
	delete (globalThis as { __marklessRowMint?: unknown }).__marklessRowMint;
});
