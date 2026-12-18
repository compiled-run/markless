import { expect, test } from 'vitest';
import { PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE } from '@markless/serializer/protocol-global-events';
import { compileTsrxModule } from '../../compiler/src/index.ts';
import { renderToStream } from '../src/render-to-stream.ts';

// The value here is slower than the first send: its wait is already over when the page renders.
const firstSendGone = { wait: async () => {} };

const HELPERS =/from '@markless\/web\/fns\/([^']+)'/g;

async function compiledPage(source: string) {
	const compiled = await compileTsrxModule({ filename: 'src/Queue.tsrx', source, symbols: [] });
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
		readonly marklessRenderSsr: (...args: unknown[]) => unknown;
	};
	return { renderSsr: loaded.marklessRenderSsr };
}

const page = (owner: string) => `
import { computed, state } from '@markless/core';

function Rows({ items }) @{
	let moves = state(0);

	<section ${owner}={() => moves++}>
		<b>{moves}</b>
		@for (const item of items; key item) {
			<i>{item}</i>
		}
	</section>
}

export function Queue() @{
	const items = computed(async () => new Promise((resolve) => setTimeout(() => resolve(['a', 'b']), 20)));

	<main>
		@try {
			<Rows items={items} />
		} @pending {
			<p>loading</p>
		}
	</main>
}
`;

async function streamed(owner: string) {
	const stream = await renderToStream((await compiledPage(page(owner))) as never, { clock: firstSendGone });
	let appends = '';
	for await (const chunk of stream.appends()) appends += chunk;
	return { shell: stream.shell, appends };
}

const relaysFor = (html: string, name: string) =>
	html.includes(`${JSON.stringify([name])},${JSON.stringify(PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE)}`);

test("a streamed arm that brings the page's first document owner installs that owner's relay", async () => {
	const { shell, appends } = await streamed('onDocumentKeyDown');
	expect(shell).toContain('loading');
	expect(relaysFor(shell, 'document.keydown')).toBe(false);
	expect(appends).toContain(`${PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE}="document.keydown"`);
	expect(relaysFor(appends, 'document.keydown')).toBe(true);
});

test('a streamed arm without a document or window owner adds no relay', async () => {
	const { appends } = await streamed('onClick');
	expect(appends).not.toContain(PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE);
	expect(appends).not.toContain('__mGR');
});
