import { expect, test } from 'vitest';
import type { SemanticComponentEdge } from '../src/artifacts.ts';
import { compileTsrxModule } from '../src/index.ts';
import {
	componentEdgeInstancePaths,
	componentEdgeInstanceSegment,
	componentEdgeSymbolRoutes,
	importedSymbolRoutes,
} from '../src/component-edge-instance.ts';

function edge(index: number, span: [number, number], importSource?: string): SemanticComponentEdge {
	return {
		id: `component-edge:${index}`,
		parentComponentName: 'Page',
		childComponentName: `Child${index}`,
		...(importSource ? { importSource } : {}),
		sourceSpan: { filename: 'src/Page.tsrx', start: span[0], end: span[1] },
		props: [],
		children: { childCount: 0 },
		branchScopeIds: [],
		keyedRepeatScopeIds: [],
	};
}

test('a projected child nests under the component it was projected into', () => {
	// <Root><Trigger/></Root><Other/>
	const edges = [edge(0, [0, 40], './ui'), edge(1, [10, 25], './ui'), edge(2, [50, 60], './ui')];
	const paths = componentEdgeInstancePaths(edges);

	expect(paths.get('component-edge:0')).toBe('c0:');
	expect(paths.get('component-edge:1')).toBe('c0:p1:');
	expect(paths.get('component-edge:2')).toBe('c2:');
});

test('a projected child never collides with the host component own edges', () => {
	const edges = [edge(0, [0, 40], './ui'), edge(1, [10, 25], './ui')];
	const projected = componentEdgeInstanceSegment(edges[1], edges);
	// Root's own second edge is numbered inside Root's module, so the page sees
	// it as 'c0:' + 'c1:'. The projected segment kind keeps the two apart.
	expect(projected).toBe('c0:p1:');
	expect(projected).not.toBe('c0:c1:');
});

// A same-module child owns its own cells and symbols exactly like an imported
// one; its symbols route back to this module's resolver once the prefix is
// stripped, so it carries the same instance path.
test('a child declared in the same module carries an instance path', () => {
	const edges = [edge(0, [0, 40])];
	expect(componentEdgeInstanceSegment(edges[0], edges)).toBe('c0:');
});

test('nested projection keeps one projected segment per enclosing component', () => {
	// <Root><Content><Item/></Content></Root>
	const edges = [edge(0, [0, 60], './ui'), edge(1, [10, 50], './ui'), edge(2, [20, 40], './ui')];
	const paths = componentEdgeInstancePaths(edges);

	expect(paths.get('component-edge:2')).toBe('c0:p1:p2:');
});

// The instance path is only useful if it survives to the compiled result: the
// bundler builds one symbol route per composed edge from this artifact, and a
// missing entry silently falls back to the positional prefix, which sends a
// projected child's symbols to the component it was projected into.
test('a compiled module publishes the instance path of every composed edge', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import Root from './root.tsrx';
import Trigger from './trigger.tsrx';
export default function Page() @{
	<section>
		<Root>
			<Trigger />
		</Root>
	</section>
}`,
		symbols: [],
	});

	expect(result.boundSymbolResolver.componentEdgeInstancePaths).toEqual([
		{ componentEdgeId: 'component-edge:0', instancePath: 'c0:' },
		{ componentEdgeId: 'component-edge:1', instancePath: 'c0:p1:' },
	]);
});

// Two placements of Desk each bind Sheet's callback to their own state: the
// Desk-to-Sheet edge keeps one row, so the second placement's full path routes on its own.
test('a second placement of a same-module owner gets a route for its own instance path', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { state } from '@markless/core';
export default function Page() @{
	<main>
		<Desk />
		<Desk />
	</main>
}
function Desk() @{
	let open = state('yes');
	<div>
		<p>{open}</p>
		<Sheet close={() => (open = 'no')} />
	</div>
}
function Sheet({ close }: { close: () => void }) @{
	<button onClick={() => close()}>Close</button>
}`,
		symbols: [],
	});

	const routes = componentEdgeSymbolRoutes(compiled, undefined);
	const sheetRoutes = routes.filter((route) => route.componentEdgeId === 'component-edge:2');
	expect(sheetRoutes.map((route) => route.prefix)).toEqual(['c1:c2:', 'c2:']);
	const rowsOf = (route: (typeof routes)[number]) => Object.values(route.boundSymbols ?? {});
	expect(rowsOf(sheetRoutes[0]!).length).toBeGreaterThan(0);
	for (const row of rowsOf(sheetRoutes[0]!)) expect(row).toMatch(/:1\/2$/);
	for (const row of rowsOf(sheetRoutes[1]!)) expect(row).toMatch(/:0\/2$/);
	expect(importedSymbolRoutes(routes)).toEqual([]);
});

// The browser turns a symbol's path into its host path to tell one component's element handle from another's of the same name.
test('a component after another in the file has its elements under the number its symbols carry', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { Box, Panel } from './box.tsrx';
function Pair({ children }) @{ <div><Box /><Box />{children}</div> }
export function Page() @{ <main><Pair /><Panel /></main> }`,
		symbols: [],
	});

	const placed = /"hostPrefix":"((?:c\d+:)+)","symbolPrefix":"([^"]+)"/g;
	const pairs = [...(result.publicRenderModule.ssrModuleSource ?? '').matchAll(placed)].map(([, host, symbol]) => [host, symbol]);
	expect(pairs.length).toBeGreaterThan(0);
	expect(pairs.filter(([host, symbol]) => host !== symbol)).toEqual([]);
	expect(pairs.map(([host]) => host)).toContain('c3:');
});
