import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const box = {
	filename: 'src/box.tsui',
	importSource: './box.tsui',
	source: 'export function Box({ children }) @{ <section><h2>box</h2>{children}</section> }',
};
const list = '@for (const item of items; key item.id) { <b>{item.id}</b> }';
const page = (imports: string, markup: string, local = '') => ({
	filename: 'src/page.tsui',
	importSource: './page.tsui',
	source: `${imports}
import { state } from '@markless/core';
${local}
export function Page() @{
	let items = state([{ id: 1 }]);
	const add = () => { items = [...items, { id: 2 }]; };
	${markup}
}`,
});

async function repeats(modules: Parameters<typeof compileTsrxModulesWithInterfaces>[0]) {
	const compiled = await compileTsrxModulesWithInterfaces(modules);
	return compiled.at(-1)!.protocolView.keyedRepeats ?? [];
}

test('a list handed on by an imported component belongs to the element that finally holds it', async () => {
	const layout = {
		filename: 'src/layout.tsui',
		importSource: './layout.tsui',
		source: `import { Box } from './box.tsui';
export function Layout({ children }) @{ <Box><h3>layout</h3>{children}</Box> }`,
	};
	const [repeat] = await repeats([
		box,
		layout,
		page(
			`import { Layout } from './layout.tsui';`,
			`<Layout><button onClick={add}>add</button>${list}</Layout>`,
		),
	]);
	expect(repeat).toMatchObject({ parentHostNodeId: 'c0:c0:h0', rowStartOffset: 3 });
});

test('the same for a component of the same file, inside an element', async () => {
	const [repeat] = await repeats([
		box,
		page(
			`import { Box } from './box.tsui';`,
			`<main><i>before</i><Box /><Layout><button onClick={add}>add</button>${list}</Layout></main>`,
			'function Layout({ children }) @{ <Box>{children}</Box> }',
		),
	]);
	expect(repeat).toMatchObject({ parentHostNodeId: 'c2:c0:h0', ownerHostNodeId: 'h0', rowStartOffset: 2 });
});

test('a component that hands its children to itself still compiles', async () => {
	await expect(
		repeats([
			page(
				'',
				`<main><Loop deep={0}><button onClick={add}>add</button>${list}</Loop></main>`,
				'function Loop({ deep, children }) @{ <Loop deep={deep + 1}>{children}</Loop> }',
			),
		]),
	).resolves.toHaveLength(1);
});
