import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A child inside a keyed `@for` row given a prop written inline over the component's
// own values receives that value on the server, as the same child outside the row does.

const pageSource = (
	prop: string,
	outside = '',
) => `import { computed, state } from '@markless/core';
import { Chip } from './Chip.tsui';

export default function Board() @{
	let mode = state({ tone: 'primary' as string | null });
	const fallback = computed(() => (mode.tone === null ? 'outline' : null));
	let rows = state([{ id: 'a' }, { id: 'b' }]);
	const prefix = 'is-';
	const marks = [(tone) => 'is-' + tone];

	<ul>
		${outside}
		@for (const row of rows; key row.id) {
			<li>
				<Chip kind={${prop}} />
			</li>
		}
	</ul>
}`;

type ChipProps = { readonly kind?: unknown };

function recordingChip(received: unknown[]) {
	return {
		renderSsr: (props: ChipProps) => {
			received.push(props.kind);
			return {
				html: '<b></b>',
				elementCount: 1,
				view: {
					locators: [],
					events: [],
					domUpdates: [],
					behaviors: [],
					elementHandles: [],
				},
			};
		},
	};
}

function ssrTestModuleSource(page: Awaited<ReturnType<typeof compileTsrxModule>>): string {
	return [
		`const payloadState = ${JSON.stringify(page.protocolState)};`,
		`const payloadView = ${JSON.stringify(page.protocolView)};`,
		page.publicRenderModule.renderDataModuleSource,
		page.publicRenderModule.ssrModuleSource.replace(
			/import (?:__marklessSsrComponent0|\{ [^}]+ as __marklessSsrComponent0 \}) from [^;]+;/,
			'const __marklessSsrComponent0 = globalThis.__marklessRowEdgeInlinePropChip;',
		),
		'export { marklessRenderSsr };',
	].join('\n');
}

async function renderRows(prop: string): Promise<unknown[]> {
	const page = await compileTsrxModule({
		filename: 'src/Board.tsui',
		source: pageSource(prop),
		symbols: [],
	});
	const received: unknown[] = [];
	const scope = globalThis as typeof globalThis & { __marklessRowEdgeInlinePropChip?: unknown };
	scope.__marklessRowEdgeInlinePropChip = recordingChip(received);
	try {
		const source = ssrTestModuleSource(page).replace(
			/from (['"])@markless\/web\/fns\/([^'"]+)\1/g,
			(_match, _quote: string, helperModule: string) =>
				`from '${new URL(`../../web/src/fns/${helperModule}.ts`, import.meta.url).href}'`,
		);
		const module = (await import(
			`data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`
		)) as { marklessRenderSsr: () => Promise<unknown> };
		await module.marklessRenderSsr();
	} finally {
		delete scope.__marklessRowEdgeInlinePropChip;
	}
	return received;
}

test.each([
	['a ternary of literals over state', `mode.tone ? 'primary' : 'outline'`, 'primary'],
	['a nullish fallback over state', `mode.tone ?? 'outline'`, 'primary'],
	['a logical and over state', `mode.tone && 'filled'`, 'filled'],
	['a template literal over state', '`btn-${mode.tone}`', 'btn-primary'],
	['a ternary of literals over a computed', `fallback ? 'outline' : 'primary'`, 'primary'],
	['a ternary with a const of the component', `mode.tone ? prefix + mode.tone : 'outline'`, 'is-primary'],
])('%s reaches the child in every row', async (_, prop, kind) => {
	expect(await renderRows(prop)).toEqual([kind, kind]);
});

const outside = (prop: string) => pageSource(`mode.tone`, `<Chip kind={${prop}} />`);
test.each([
	['state inside the row', `mode.tone ? marks[0](mode.tone) : 'outline'`, pageSource],
	['a computed inside the row', `fallback ? marks[0](fallback) : 'primary'`, pageSource],
	['state outside the row', `mode.tone ? marks[0](mode.tone) : 'outline'`, outside],
	['a computed outside the row', `fallback ? marks[0](fallback) : 'primary'`, outside],
])('a ternary that runs a function held in a value over %s is a build error at the prop', async (_, prop, page) => {
	const source = page(prop);
	const compiled = await compileTsrxModule({ filename: 'src/Board.tsui', source, symbols: [] });
	const refusal = collectTsrxModuleDiagnostics(compiled).find(
		(diagnostic) => diagnostic.code === 'MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED',
	);
	expect(refusal?.severity).toBe('error');
	expect(refusal?.message).toContain(prop);
});
