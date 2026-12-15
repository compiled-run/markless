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
	return (await loaded.marklessRenderSsr()).html;
}

// Optional chaining is ordinary JavaScript wherever a template reads a value: tests, attributes and text.
const page = (body: string, value = "{ name: 'Kody', imageKey: 'kody.png' as string | null }") => `
import { computed, state } from '@markless/core';

export default function Photo() @{
	const me = computed(async () => (${value}) as { name: string; imageKey: string | null } | null);
	let confirming = state(false);

	<main>
		@try {
			<form>
				${body}
			</form>
		} @pending {
			<p>wait</p>
		} @catch (error) {
			<p data-error>{error.message}</p>
		}
	</main>
}`;

const button = `<button type="button" onClick={() => (confirming = true)}>{confirming ? 'Are you sure?' : 'Delete'}</button>`;

for (const [name, body, expected] of [
	['@if test', `@if (me?.imageKey) { ${button} }`, '>Delete</button>'],
	[
		'@else if test',
		`@if (!me) { <p>none</p> } @else if (me?.imageKey) { ${button} } @else { <p>no photo</p> }`,
		'>Delete</button>',
	],
	[
		'attribute',
		`<img alt={me?.name} src={'/images/' + me?.imageKey} />`,
		'src="/images/kody.png"',
	],
	['text', `<p>{me?.name ?? 'nobody'}</p>`, '<p>Kody</p>'],
	[
		'@switch discriminant',
		`@switch (me?.name) { @case 'Kody': { ${button} } @default: { <p>someone</p> } }`,
		'>Delete</button>',
	],
] as const)
	test(`optional chaining in an ${name} renders on the server`, async () => {
		const html = await serverRender(page(body));
		expect(html).toContain(expected);
		expect(html).not.toContain('data-error');
	});

test('optional chaining over a null value renders the other arm', async () => {
	const html = await serverRender(
		page(`@if (me?.imageKey) { ${button} } @else { <p>no photo</p> }`, 'null'),
	);
	expect(html).toContain('<p>no photo</p>');
});
