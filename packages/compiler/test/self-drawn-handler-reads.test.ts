import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const page = (tree: string, given: string) => `import { state } from '@markless/core';
type Leaf = { id: string; kids: Leaf[] };
const LEAVES: Leaf[] = [];
${tree}
export default function Page() @{
	let count = state(1);
	<main>
		<button type="button" onClick={() => count++}>{count}</button>
		@for (const leaf of LEAVES; key leaf.id) {
			<Tree leaf={leaf} count={${given}} />
		}
	</main>
}
`;

const DESTRUCTURED = `function Tree({ leaf, count }: { leaf: Leaf; count: number }) @{
	<li>
		<button type="button" onClick={() => console.log(leaf.id, count)}>{leaf.id}</button>
		@for (const kid of leaf.kids; key kid.id) {
			<Tree leaf={kid} count={count} />
		}
	</li>
}`;

const WHOLE = `function Tree(props: { leaf: Leaf; count: number }) @{
	<li>
		<button type="button" onClick={() => console.log(props.leaf.id, props.count)}>{props.leaf.id}</button>
		@for (const kid of props.leaf.kids; key kid.id) {
			<Tree leaf={kid} count={props.count} />
		}
	</li>
}`;

const FLAT = `function Tree({ leaf, count }: { leaf: Leaf; count: number }) @{
	<button type="button" onClick={() => console.log(leaf.id, count)}>{leaf.id}</button>
}`;

async function followed(source: string) {
	const [artifacts] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/Page.tsui', source },
	]);
	const { semanticGraph, captureAnalysis } = artifacts!;
	const props = semanticGraph.graphBindings.flatMap((binding) => binding.followsProps ?? []);
	const read = captureAnalysis.extractedSymbols.flatMap((symbol) =>
		symbol.kind === 'event-handler'
			? symbol.captureSlots.flatMap((slot) =>
					slot.propName
						? slot.routes.map((route) => [
								slot.propName,
								route.kind === 'graph-reference' ? route.graphNodeId : route.kind,
							])
						: [],
				)
			: [],
	);
	return { props, read: Object.fromEntries(read) };
}

for (const [form, tree] of [
	['named props', DESTRUCTURED],
	['the whole props object', WHOLE],
] as const)
	test(`a handler in a component that renders itself reads a changing prop through a computed (${form})`, async () => {
		expect(await followed(page(tree, 'count'))).toEqual({
			props: ['count'],
			read: { leaf: 'prop:props', count: 'computed:levelProps:Tree' },
		});
	});

test('a prop nothing changes gets no computed', async () => {
	expect((await followed(page(DESTRUCTURED, '3'))).props).toEqual([]);
});

test('a component that does not render itself gets no computed', async () => {
	expect((await followed(page(FLAT, 'count'))).props).toEqual([]);
});
