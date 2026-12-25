import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import {
	componentEdgePathsEndingAt,
	componentPlacementChains,
} from '../src/component-edge-instance.ts';

// A component that renders itself from many `@switch` arms has one self edge per
// arm. Edge paths walk a cycle once, so they must not grow with the number of
// other self edges: a path that re-entered the component through a sibling arm's
// edge counted every ordering of the arms, and 12 arms ran out of memory.

const ARM_TAGS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'em', 'strong', 'blockquote', 'pre', 'del', 'th', 'td', 'tr'];

function switchArms(armCount: number, child: string, leaf = ''): string {
	const arms = ARM_TAGS.slice(0, armCount).map(
		(tag) => `		@case '${tag}': {
			<${tag}>
				@for (const child of node.children; key child.key) {
					<${child} node={child} />
				}
			</${tag}>
		}`,
	);
	return `export default function Tree({ node }) @{
	@switch (node.tag) {
		@case '#text': {
			<span>{node.text}</span>
		}
${arms.join('\n')}
	}
}
${leaf}`;
}

const recursive = (armCount: number) => switchArms(armCount, 'Tree');
const nonRecursive = (armCount: number) =>
	switchArms(
		armCount,
		'Leaf',
		`
export function Leaf({ node }) @{
	<i>{node.key}</i>
}
`,
	);

async function compile(source: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/tree.tsrx',
		source,
		buildId: 'b',
		resolverId: 'r',
		symbols: [],
	});
	expect(compiled.diagnostics ?? []).toEqual([]);
	return compiled;
}

// The paths the bound-symbol resolver and capture analysis plan rows for, and the chains the render definitions place the component by.
function edgePathWork(compiled: Awaited<ReturnType<typeof compile>>): number {
	const edges = compiled.semanticGraph.componentEdges;
	const paths = edges.reduce(
		(total, edge) => total + componentEdgePathsEndingAt(edge, compiled.semanticGraph).length,
		0,
	);
	const chains = compiled.semanticGraph.components.reduce(
		(total, component) => total + componentPlacementChains(component.name, edges).length,
		0,
	);
	return paths + chains;
}

test.each([4, 6])(
	'%i self-recursive arms plan as many edge paths as the same arms rendering another component',
	async (armCount) => {
		const control = edgePathWork(await compile(nonRecursive(armCount)));
		expect(control).toBe(2 * armCount);
		expect(edgePathWork(await compile(recursive(armCount)))).toBe(control);
	},
);

test('a component rendering itself from 18 switch arms compiles and renders every level and keyed row', async () => {
	const compiled = await compile(recursive(ARM_TAGS.length));
	expect(compiled.semanticGraph.componentEdges).toHaveLength(ARM_TAGS.length);
	expect(edgePathWork(compiled)).toBe(edgePathWork(await compile(nonRecursive(ARM_TAGS.length))));

	const testSource = [
		`const payloadState = ${JSON.stringify(compiled.protocolState)};`,
		`const payloadView = ${JSON.stringify(compiled.protocolView)};`,
		compiled.publicRenderModule.renderDataModuleSource,
		compiled.publicRenderModule.ssrModuleSource,
		'export { marklessRenderSsr };',
	]
		.join('\n')
		.replace(
			/from (['"])@markless\/web\/fns\/([^'"]+)\1/g,
			(_match, _quote: string, helperModule: string) =>
				`from '${new URL(`../../web/src/fns/${helperModule}.ts`, import.meta.url).href}'`,
		);
	const module = (await import(
		`data:text/javascript;charset=utf-8,${encodeURIComponent(testSource)}`
	)) as { marklessRenderSsr: (props: unknown) => Promise<{ readonly html: string }> };
	const text = (key: string, value: string) => ({ tag: '#text', key, text: value, children: [] });
	const { html } = await module.marklessRenderSsr({
		node: {
			tag: 'blockquote',
			key: 'root',
			children: [
				{ tag: 'h2', key: 'a', children: [text('a1', 'alpha')] },
				{
					tag: 'ul',
					key: 'b',
					children: [
						{ tag: 'li', key: 'b1', children: [text('b1t', 'one')] },
						{ tag: 'li', key: 'b2', children: [{ tag: 'em', key: 'b2e', children: [text('b2t', 'two')] }] },
					],
				},
			],
		},
	});

	expect(html.replace(/<!--[^]*?-->/g, '').replace(/\s+[a-z-]+="[^"]*"/g, '')).toBe(
		'<blockquote><h2><span>alpha</span></h2><ul><li><span>one</span></li><li><em><span>two</span></em></li></ul></blockquote>',
	);
});
