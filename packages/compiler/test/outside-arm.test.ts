import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { linkedRenderDataBoundarySymbols } from '../src/passes/link/interface-link.ts';

const PARTS = `
import { computed, element, shared, state } from '@markless/core';

function Panel() @{
	let hits = state(0);
	<em onClick={() => hits = hits + 1}>{hits}</em>
}
`;

async function armModules(page: string) {
	const compiled = await compileTsrxModule({ filename: 'src/Page.tsui', source: PARTS + page, symbols: [] });
	return linkedRenderDataBoundarySymbols({
		compiled,
		link: {},
		clientLink: true,
		renderDataId: 'virtual:render-data',
		resolverId: 'virtual:resolver',
		symbolModuleId: (symbolId: string) => `virtual:symbol:${symbolId}`,
		boundaryExportName: (index: number) => `boundaryUpdate${String(index)}`,
		branchExportName: (index: number) => `branchUpdate${String(index)}`,
	} as never)
		.filter((symbol) => symbol.manifest.kind === 'branch-update')
		.map((symbol) => symbol.module.source);
}

const page = (around: string) => `
export function App() @{
	let open = state(false);
	const names = state(['one']);

	<main>
		<button type="button" onClick={() => open = !open}>{open ? 'shut' : 'open'}</button>
		${around}
		@if (open) { <Panel /> }
	</main>
}
`;

test('an @if with no component and no list beside it draws from the page as it is', async () => {
	const [source] = await armModules(page('<p title={open}>text</p>'));
	expect(source).toContain('renderPrerenderBranch(marklessPrerenderData,');
	expect(source).not.toContain('marklessOutside');
});

test('an @if beside a component or a list draws its arm without them', async () => {
	for (const beside of ['<Panel />', '<div>@for (const name of names; key name) { <p>{name}</p> }</div>', '@if (names.length) { <Panel /> }']) {
		const sources = await armModules(page(beside));
		const source = sources.at(-1);
		expect(source).toMatch(/const marklessOutside = \{"template:App":\[\d+\]\};/);
		expect(source).toContain('renderPrerenderBranch({ ...marklessPrerenderData, keepsShown: true,');
	}
});

test('an @if whose arm shows its own component again draws the whole component', async () => {
	const [source] = await armModules(`
export function App({ depth }: { depth: number }) @{
	let open = state(false);

	<main>
		<button type="button" onClick={() => open = !open}>Open</button>
		<Panel />
		@if (open) { <App depth={depth + 1} /> }
	</main>
}
`);
	expect(source).not.toContain('marklessOutside');
});

test('parts that ask their place in a list are drawn with an arm that holds one', async () => {
	const family = `
const list = shared(() => {
	const members = element<HTMLElement[]>();
	return { members };
}, { scope: 'subtree' });

function Member() @{
	const w = list();
	const own = element<HTMLElement>();
	const at = computed(() => w.members.indexOf(own as HTMLElement));
	<p el={[w.members, own]} title={at}>member</p>
}
`;
	const [source] = await armModules(family + page('<Member />').replace('@if (open) { <Panel /> }', '@if (open) { <Member /> }'));
	expect(source).toContain('renderPrerenderBranch(marklessPrerenderData,');
});
