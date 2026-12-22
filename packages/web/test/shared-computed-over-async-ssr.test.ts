import { expect, test } from 'vitest';
import { compileTsrxModule } from '../../compiler/src/index.ts';

// A shared() computed over an async value has no value until its @try boundary settles, so the
// server derives it there and never before the first component renders.

const HELPERS = /from '@markless\/web\/fns\/([^']+)'/g;

async function serverRender(source: string) {
	const compiled = await compileTsrxModule({ filename: 'src/Page.tsrx', source, symbols: [] });
	const ssr = compiled.publicRenderModule.ssrModuleSource.replace(
		HELPERS,
		(_match, helper: string) => `from '${new URL(`../src/fns/${helper}.ts`, import.meta.url).href}'`,
	);
	const module = [
		`const payloadState = ${JSON.stringify(compiled.protocolState)};`,
		`const payloadView = ${JSON.stringify(compiled.protocolView)};`,
		`const marklessRenderData = ${JSON.stringify(compiled.renderData)};`,
		ssr,
		'export { marklessRenderSsr };',
	].join('\n');
	const loaded = (await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(module)}`)) as {
		readonly marklessRenderSsr: (props?: unknown) => Promise<{ readonly html: string }>;
	};
	return (await loaded.marklessRenderSsr({})).html;
}

const page = (body: string) => `
import { computed, shared, state } from '@markless/core';
const orders = shared(() => {
	const dropped = state('b');
	const rows = computed(async () => ['a', 'b', 'c']);
	const kept = computed(() => rows.filter((row) => row !== dropped));
	const summary = computed(() => kept.length + ' of ' + rows.length);
	const label = computed(() => 'without ' + dropped);
	return { rows, kept, summary, label };
}, { scope: 'app' });
${body}
`;

test('a shared computed over a loaded value renders once the boundary that shows it settles', async () => {
	const html = await serverRender(
		page(`export default function Page() @{
	const list = orders();
	<main>
		<b>{list.label}</b>
		@try { <p>{list.summary}</p> } @pending { <i>wait</i> }
	</main>
}`),
	);
	expect(html).toContain('<p>2 of 3</p>');
	expect(html).toContain('<b>without b</b>');
});

test('a component beside it that shows none of it renders', async () => {
	const html = await serverRender(
		page(`export function Kept() @{
	const list = orders();
	@try {
		<ul>@for (const row of list.kept; key row) { <li>{row}</li> }</ul>
	} @pending { <i>wait</i> }
}
export default function Page() @{ <main>plain</main> }`),
	);
	expect(html).toContain('plain');
});
