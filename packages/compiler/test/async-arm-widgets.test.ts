import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { linkedRenderDataBoundarySymbols } from '../src/passes/link/interface-link.ts';

const PANEL_FAMILY = `
import { shared, state } from '@markless/core';

export const panelState = shared(() => {
	const panel = state({ open: false });
	return { ...panel };
}, { scope: 'subtree' });

export function PanelRoot({ children }) @{
	const panel = panelState();
	<div ui-open={panel.open}>{children}</div>
}

export function PanelToggle({ children }) @{
	const panel = panelState();
	<button aria-expanded={panel.open ? 'true' : 'false'} onClick={() => panel.open = !panel.open}>{children}</button>
}
`;

const FRAME = `
import { state } from '@markless/core';

export function Frame({ children }) @{
	let hits = state(0);
	<section onClick={() => hits = hits + 1}>{hits}{children}</section>
}
`;

// A @try arm the browser draws after Try again files the widgets it rooted; an arm that roots none downloads nothing for it.
for (const [shape, childSource, names, content, widget] of [
	['a family root holding its parts', PANEL_FAMILY, 'PanelRoot, PanelToggle', '<PanelRoot><PanelToggle>Open</PanelToggle></PanelRoot>', true],
	['a stateful frame holding page markup', FRAME, 'Frame', '<Frame><p>ready</p></Frame>', false],
] as const)
	test(`a @try arm holding ${shape} ${widget ? 'files' : 'files no'} widgets when it settles`, async () => {
		const child = await compileTsrxModule({ filename: 'src/Parts.tsrx', source: childSource, symbols: [] });
		const interfaces = { './Parts.tsrx': child.moduleGraphInterface };
		const compiled = await compileTsrxModule({
			filename: 'src/PartsHost.tsrx',
			source: `
import { computed } from '@markless/core';
import { ${names} } from './Parts.tsrx';

export function App() @{
	const list = computed(async () => ['a', 'b']);

	<main>
		@try {
			<section>
				${content}
				<ul>
					@for (const item of list; key item) {
						<li>{item}</li>
					}
				</ul>
			</section>
		} @catch (error, reset) {
			<button type="button" onClick={reset}>Try again</button>
		}
	</main>
}
`,
			symbols: [],
			importedModuleInterfaces: interfaces,
		});
		const boundaryId = compiled.protocolView.asyncBoundaries[0]!.id;
		expect(compiled.symbolModules.widgetBoundaryIds?.includes(boundaryId) === true).toBe(widget);
		const settle = linkedRenderDataBoundarySymbols({
			compiled,
			link: { importedModuleInterfaces: interfaces },
			clientLink: true,
			renderDataId: 'virtual:render-data',
			resolverId: 'virtual:resolver',
			symbolModuleId: (symbolId: string) => `virtual:symbol:${symbolId}`,
			boundaryExportName: (index: number) => `boundaryUpdate${String(index)}`,
		} as never).find((symbol) => symbol.manifest.kind === 'async-boundary-update');
		expect(settle).toBeDefined();
		expect(settle!.module.source.includes('for (const definition of rendered.sharedDefinitions ?? [])')).toBe(widget);
	});
