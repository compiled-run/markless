import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const parts = {
	widget: `export function Tally({ name, children }: { name: string; children: Children }) @{
	const own = tally();
	own.name = name;

	<section data-tally={name}>{children}</section>
}`,
	wrapper: `export function Boxed({ name, children }: { name: string; children: Children }) @{
	<div><Tally name={name}>{children}</Tally></div>
}`,
	outer: `export function Framed({ name, children }: { name: string; children: Children }) @{
	<article><Boxed name={name}>{children}</Boxed></article>
}`,
	part: `export function Pick() @{
	const own = tally();

	<b>{own.name}</b>
}`,
};

async function load(order: ReadonlyArray<keyof typeof parts>) {
	const page = await compileTsrxModule({
		filename: 'src/tally.tsui',
		source: `import { shared, state } from '@markless/core';
import type { Children } from '@markless/core';

const tally = shared(() => { const s = state({ name: '' }); return { ...s }; }, { scope: 'subtree' });

${order.map((part) => parts[part]).join('\n\n')}
`,
		symbols: [],
	});
	expect(collectTsrxModuleDiagnostics(page).filter(({ severity }) => severity === 'error')).toEqual([]);
	const { renderDataModuleSource, ssrModuleSource, ssrComponentExports } = page.publicRenderModule;
	const functionOf = (name: string) => ssrComponentExports!.find(({ exportName }) => exportName === name)!.ssrFunctionName;
	const source = [
		`const payloadState = ${JSON.stringify(page.protocolState)};`,
		`const payloadView = ${JSON.stringify(page.protocolView)};`,
		renderDataModuleSource,
		ssrModuleSource!.replace(
			/from (['"])@markless\/web\/fns\/([^'"]+)\1/g,
			(_match, _quote: string, helper: string) => `from '${new URL(`../../web/src/fns/${helper}.ts`, import.meta.url).href}'`,
		),
		`export { ${functionOf('Boxed')} as Boxed, ${functionOf('Framed')} as Framed };`,
	].join('\n');
	return (await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`)) as Record<
		'Boxed' | 'Framed',
		{ readonly marklessWidgetRoots?: ReadonlyArray<string>; readonly marklessChildrenWidgetRoot?: string }
	>;
}

// Placements are numbered in the order the file writes them.
for (const { order, boxed, framed } of [
	{ order: ['widget', 'wrapper', 'outer', 'part'], boxed: 'c0:', framed: 'c1:c0:' },
	{ order: ['wrapper', 'widget', 'outer', 'part'], boxed: 'c0:', framed: 'c1:c0:' },
	{ order: ['part', 'outer', 'wrapper', 'widget'], boxed: 'c1:', framed: 'c0:c1:' },
] as const) {
	test(`a component that wraps a widget of its own file knows it, written as ${order.join(', ')}`, async () => {
		const { Boxed, Framed } = await load(order);

		expect(Boxed.marklessWidgetRoots).toEqual(['shared:src/tally.tsui#tally']);
		expect(Boxed.marklessChildrenWidgetRoot).toBe(boxed);
		expect(Framed.marklessWidgetRoots).toEqual(['shared:src/tally.tsui#tally']);
		expect(Framed.marklessChildrenWidgetRoot).toBe(framed);
	});
}
