import { expect, test } from 'vitest';
import { compileTsrxModule } from '../../compiler/src/index.ts';

const HELPERS = /from '@markless\/web\/fns\/([^']+)'/g;

async function serverRender(source: string) {
	const compiled = await compileTsrxModule({ filename: 'src/Page.tsrx', source, symbols: [] });
	const ssr = compiled.publicRenderModule.ssrModuleSource.replace(
		HELPERS,
		(_match, helper: string) =>
			`from '${new URL(`../src/fns/${helper}.ts`, import.meta.url).href}'`,
	);
	const module = [
		`const payloadState = ${JSON.stringify(compiled.protocolState)};`,
		`const payloadView = ${JSON.stringify(compiled.protocolView)};`,
		`const marklessRenderData = ${JSON.stringify(compiled.renderData)};`,
		ssr,
		'export { marklessRenderSsr };',
	].join('\n');
	const loaded = (await import(
		`data:text/javascript;charset=utf-8,${encodeURIComponent(module)}`
	)) as { readonly marklessRenderSsr: () => Promise<{ readonly html: string }> };
	return (await loaded.marklessRenderSsr()).html.replace(/<!--.*?-->/g, '');
}

test.each(['own', 'other'])("the server shows a page's own state when a store has a state called own: %s", async (name) => {
	const html = await serverRender(`
import { computed, shared, state } from '@markless/core';

const box = shared(() => {
	let own = state(7);
	return { count: own, add() { own = own + 1; } };
});

export default function Page() @{
	let ${name} = state(['a', 'b']);
	const store = box();
	const joined = computed(() => ${name}.join('+'));

	<main>
		<b>{store.count}</b>
		<u>{joined}</u>
		@for (const it of ${name}; key it) { <i>{it}</i> }
	</main>
}`);
	expect(html).toContain('<b>7</b>');
	expect(html).toContain('<u>a+b</u>');
	expect(html).toContain('<i>a</i><i>b</i>');
});
