import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const TREE = `import { state } from '@markless/core';
type Leaf = { id: string; kids?: Leaf[] };
export function Tree({ leaf, onPick, onMove }: { leaf: Leaf; onPick?: (leaf: Leaf) => void; onMove?: (leaf: Leaf, to: number) => void }) @{
	<li>
		<button type="button" onClick={() => onPick?.(leaf)}>{leaf.id}</button>
		<button type="button" onClick={() => onMove?.(leaf, 1)}>move</button>
		@for (const kid of leaf.kids ?? []; key kid.id) {
			<Tree leaf={kid} onPick={onPick} onMove={onMove} />
		}
	</li>
}
export function Outer({ leaf, onPick }: { leaf: Leaf; onPick?: (leaf: Leaf) => void }) @{
	<ul>
		@if (leaf.kids) {
			<Inner leaf={leaf} onPick={onPick} />
		}
	</ul>
}
export function Inner({ leaf, onPick }: { leaf: Leaf; onPick?: (leaf: Leaf) => void }) @{
	<li>
		<button type="button" onClick={() => onPick?.(leaf)}>{leaf.id}</button>
		@for (const kid of leaf.kids ?? []; key kid.id) {
			<Outer leaf={kid} onPick={onPick} />
		}
	</li>
}
export function Flat({ onPick }: { onPick?: (id: string) => void }) @{
	<button type="button" onClick={() => onPick?.('flat')}>flat</button>
}
`;

const WRAPPER = `import { Tree, Flat } from './tree.tsui';
export default function Wrapper({ leaf, onChosen }: { leaf: { id: string }; onChosen: (leaf: { id: string }) => void }) @{
	<ul>
		<Tree leaf={leaf} onPick={onChosen} />
		<Flat onPick={onChosen} />
	</ul>
}
`;

async function compile() {
	const [tree, wrapper] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/tree.tsui', source: TREE, importSource: './tree.tsui' },
		{ filename: 'src/Wrapper.tsui', source: WRAPPER },
	]);
	return { tree: tree!, wrapper: wrapper! };
}

async function compileNamed(source: string) {
	const [artifacts] = await compileTsrxModulesWithInterfaces([{ filename: 'src/Page.tsui', source }]);
	return { artifacts: artifacts! };
}

test('a component that renders itself publishes the callbacks its levels call', async () => {
	const { tree } = await compile();
	const called = Object.fromEntries(
		tree.moduleGraphInterface.render.components.map((component) => [
			component.componentName,
			component.levelCallbackProps,
		]),
	);

	expect(called).toEqual({
		Tree: { onPick: 1, onMove: 2 },
		Outer: { onPick: 1 },
		Inner: { onPick: 1 },
		Flat: undefined,
	});
});

test('a component says which props it calls, itself or through one it hands them to', async () => {
	const { tree, wrapper } = await compile();
	const calledProps = (artifact: typeof tree, name: string) =>
		artifact.moduleGraphInterface.render.components.find((component) => component.componentName === name)?.calledProps;

	expect(calledProps(tree, 'Flat')).toEqual({ onPick: 1 });
	expect(calledProps(tree, 'Outer')).toEqual({ onPick: 1 });
	expect(calledProps(wrapper, 'Wrapper')).toEqual({ onChosen: 1 });
});

test.for([
	['written in it', '', '(leaf) => onChosen(leaf)'],
	['in a helper', 'const choose = (leaf: { id: string }) => onChosen(leaf);', '(leaf) => choose(leaf)'],
	['in the helper it is', 'const choose = (leaf: { id: string }) => onChosen(leaf);', 'choose'],
	[
		'in a helper of a helper',
		'const inner = (leaf: { id: string }) => onChosen(leaf); const choose = (leaf: { id: string }) => inner(leaf);',
		'(leaf) => choose(leaf)',
	],
])('a callback handed to such a component passes on the prop it calls: %s', async ([, helpers, onPick]) => {
	const [, wrapper] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/tree.tsui', source: TREE, importSource: './tree.tsui' },
		{
			filename: 'src/Wrapper.tsui',
			source: `import { Tree } from './tree.tsui';
export default function Wrapper({ leaf, onChosen }: { leaf: { id: string }; onChosen: (leaf: { id: string }) => void }) @{
	${helpers}
	<ul>
		<Tree leaf={leaf} onPick={${onPick}} />
	</ul>
}
`,
		},
	]);

	expect(wrapper!.moduleGraphInterface.render.components[0]?.levelCallbackProps).toEqual({ onChosen: 1 });
});

test('a handler reads its own prop where a list elsewhere names its item the same', async () => {
	const { artifacts } = await compileNamed(`import { state } from '@markless/core';
type Leaf = { id: string; kids?: Leaf[] };
function Branch({ leaf }: { leaf: Leaf }) @{
	let seen = state('');
	<li>
		<button type="button" onClick={() => (seen = leaf.id)}>{seen}</button>
		@for (const kid of leaf.kids ?? []; key kid.id) {
			<Branch leaf={kid} />
		}
	</li>
}
export default function Page() @{
	const leaves: Leaf[] = [{ id: 'a', kids: [{ id: 'b' }] }];
	<ul>
		@for (const leaf of leaves; key leaf.id) {
			<Branch leaf={leaf} />
		}
	</ul>
}
`);
	const handler = artifacts.symbolModules.modules.find((module) => module.source.includes('state:seen'));

	expect(handler?.source).toContain('context.graph.read("prop:props", ["leaf", "id"])');
	expect(handler?.source).not.toContain('context.locals');
});

test('a component inside a level is wired from that level, not from the page', async () => {
	const { artifacts } = await compileNamed(`import { state } from '@markless/core';
type Leaf = { id: string; kids?: Leaf[] };
function Press({ leaf, onPress }: { leaf: Leaf; onPress: (leaf: Leaf) => void }) @{
	<button type="button" onClick={() => onPress(leaf)}>{leaf.id}</button>
}
function Tree({ leaf, onPick }: { leaf: Leaf; onPick: (leaf: Leaf) => void }) @{
	<li>
		<Press leaf={leaf} onPress={onPick} />
		@for (const kid of leaf.kids ?? []; key kid.id) {
			<Tree leaf={kid} onPick={onPick} />
		}
	</li>
}
export default function Page() @{
	let picked = state('');
	<main>
		<Tree leaf={{ id: 'a', kids: [{ id: 'b' }] }} onPick={(leaf) => (picked = leaf.id)} />
		<output>{picked}</output>
	</main>
}
`);
	const press = artifacts.semanticGraph.componentEdges.find((edge) => edge.childComponentName === 'Press')!;

	expect(
		artifacts.boundSymbolResolver.rows
			.filter((row) => row.componentEdgePath.includes(press.id))
			.map((row) => row.componentEdgePath),
	).toEqual([[press.id]]);
});

test('a callback handed on to such a component becomes a callback of the level that hands it on', async () => {
	const { tree, wrapper } = await compile();
	const handed = (artifact: typeof tree, parent: string, child: string) =>
		artifact.semanticGraph.componentEdges
			.filter((edge) => edge.parentComponentName === parent && edge.childComponentName === child)
			.flatMap((edge) => edge.props.filter((prop) => prop.name.startsWith('on')))
			.map((prop) => [prop.name, prop.kind, prop.source]);

	expect(handed(tree, 'Tree', 'Tree')).toEqual([
		['onPick', 'callback', '(value) => onPick?.(value)'],
		['onMove', 'callback', '(value, value1) => onMove?.(value, value1)'],
	]);
	expect(handed(wrapper, 'Wrapper', 'Tree')).toEqual([
		['onPick', 'callback', '(value) => onChosen?.(value)'],
	]);
	expect(handed(wrapper, 'Wrapper', 'Flat')).toEqual([['onPick', 'graph-reference', 'onChosen']]);
});

test('a symbol of such a component names the callbacks to load first, and the edge the one it only hands on', async () => {
	const { artifacts } = await compileNamed(`type Leaf = { id: string; kids: Leaf[] };
export function Tree({ leaf, onPick, onAsk }: { leaf: Leaf; onPick: () => void; onAsk: (id: string) => boolean }) @{
	<div>
		<button type="button" onClick={onPick}>{leaf.id}</button>
		<button type="button" onKeyDown={() => { if (onAsk(leaf.id)) onPick(); }}>ask</button>
		@for (const kid of leaf.kids; key kid.id) {
			<Tree leaf={kid} onPick={onPick} onAsk={(id) => onAsk(id)} />
		}
	</div>
}
`);
	const exported = artifacts.symbolModules.modules.flatMap(
		({ source }) => /export const \w+ = (marklessLevelCalls\(.*\));/.exec(source)?.[1] ?? [],
	);

	expect(exported.sort()).toEqual([
		'marklessLevelCalls(["onAsk", "onPick"], marklessLevelRun)',
		'marklessLevelCalls(["onAsk"], marklessLevelRun)',
		'marklessLevelCalls(["onPick"], marklessLevelRun)',
		'marklessLevelCalls(["onPick"], marklessLevelRun)',
	]);
	const handed = artifacts.semanticGraph.componentEdges.flatMap(({ props }) =>
		props.flatMap((prop) => (prop.kind === 'callback' ? [[prop.name, prop.relays]] : [])),
	);
	expect(handed).toEqual([
		['onPick', 'onPick'],
		['onAsk', undefined],
	]);
});
