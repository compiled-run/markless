import { expect, test } from 'vitest';
import { compileTsrxModule } from '../../compiler/src/index.ts';

const HELPERS = /from '@markless\/web\/fns\/([^']+)'/g;
const asModule = (code: string) => `data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`;

const BOX = `import { shared, state } from '@markless/core';
export const box = shared(() => {
	let own = state(7);
	return { own, add() { own = own + 1; } };
});
`;

async function serverRender(source: string) {
	const box = await compileTsrxModule({ filename: 'src/box.tsui', source: BOX, symbols: [] });
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source,
		symbols: [],
		importedModuleInterfaces: { './box.tsui': box.moduleGraphInterface },
	});
	const ssr = compiled.publicRenderModule.ssrModuleSource
		.replace(
			HELPERS,
			(_match, helper: string) =>
				`from '${new URL(`../src/fns/${helper}.ts`, import.meta.url).href}'`,
		)
		.replace('"./box.tsui"', JSON.stringify(asModule('export const box = undefined;')));
	const module = [
		`const payloadState = ${JSON.stringify(compiled.protocolState)};`,
		`const payloadView = ${JSON.stringify(compiled.protocolView)};`,
		`const marklessRenderData = ${JSON.stringify(compiled.renderData)};`,
		ssr,
		'export { marklessRenderSsr };',
	].join('\n');
	const loaded = (await import(asModule(module))) as {
		readonly marklessRenderSsr: () => Promise<{ readonly html: string }>;
	};
	return (await loaded.marklessRenderSsr()).html.replace(/<!--.*?-->/g, '');
}

test.each(['own', 'other'])(
	"the server shows a page's own state beside a store from another file that has a state called own: %s",
	async (name) => {
		const html = await serverRender(`
import { state } from '@markless/core';
import { box } from './box.tsui';

export default function Page() @{
	let ${name} = state(['a', 'b']);
	const store = box();

	<main>
		<b>{store.own}</b>
		@for (const it of ${name}; key it) { <i>{it}</i> }
	</main>
}`);
		expect(html).toContain('<b>7</b>');
		expect(html).toContain('<i>a</i><i>b</i>');
	},
);
