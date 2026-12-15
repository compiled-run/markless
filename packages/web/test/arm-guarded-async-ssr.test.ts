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

const page = (arm: string) => `
import { computed } from '@markless/core';

export default function Header() @{
	const me = computed(async () => null as { username: string; name: string | null } | null);

	<header>
		@try {
			@if (me) {
				${arm}
			} @else {
				<a href="/login">Log In</a>
			}
		} @pending {
			<span>wait</span>
		} @catch (error) {
			<span data-error>{error.message}</span>
		}
	</header>
}`;

for (const [name, arm] of Object.entries({
	attribute: '<a href={`/users/${me.username}`}>Me</a>',
	'joined attribute': "<a href={'/users/' + me.username}>Me</a>",
	text: '<span>{me.name ?? me.username}</span>',
	'object prop': '<a data-user={JSON.stringify({ username: me.username })}>Me</a>',
}))
	test(`a closed @if arm over a null async value runs none of its expressions: ${name}`, async () => {
		const html = await serverRender(page(arm));
		expect(html).toContain('<a href="/login">Log In</a>');
		expect(html).not.toContain('data-error');
	});
