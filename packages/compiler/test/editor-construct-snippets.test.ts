import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { TsrxLanguageServer } from './support/tsrx-language-server.ts';
import { createEditorProject, removeEditorProject } from './support/typescript7-language-server.ts';

// TypeScript 7.1 loads no tsserver plugin, so the @ snippets come only from the upstream TSRX
// language server, which offers them where the cursor maps for completion.
const constructSites = {
	'body before the rendered element': `export function Ticket({ seat }: { seat: string }) @{
	const row = seat.slice(0, 1);
	@§
	<section data-row={row}>{seat}</section>
}
`,
	'body before another construct': `export function Shelf({ books }: { books: string[] }) @{
	let open = true;
	@§
	@if (open) {
		<ul>{books.length}</ul>
	}
}
`,
	'after an @if that renders the body': `export function Lamp({ lit }: { lit: boolean }) @{
	@if (lit) { <b>on</b> } @§
}
`,
	'among element children': `export function Deck() @{
	<article>
		@§
		<header />
	</article>
}
`,
	'after an @for among children': `export function Rack({ tools }: { tools: string[] }) @{
	<ol>
		@for (const tool of tools) {
			<li>{tool}</li>
		} @§
	</ol>
}
`,
	'after an @try among children': `export function Feed({ url }: { url: string }) @{
	<main>
		@try {
			<p>{url}</p>
		} @§
	</main>
}
`,
	'inside @switch': `export function Mood({ level }: { level: number }) @{
	<span>
		@switch (level) {
			@case 1: {
				<i>low</i>
			}
			@§
		}
	</span>
}
`,
};

let project = '';
beforeAll(() => {
	project = createEditorProject();
});
afterAll(() => {
	if (project) removeEditorProject(project);
});

test('the TSRX language server offers the @ construct snippets at a lone @ in a Markless file', async () => {
	const file = join(project, 'constructs.tsrx');
	const languageServer = await TsrxLanguageServer.start(project);
	try {
		for (const [site, marked] of Object.entries(constructSites)) {
			const cursor = marked.indexOf('§');
			const text = marked.replace('§', '');
			writeFileSync(file, text);
			languageServer.show(file, text);
			const before = text.slice(0, cursor).split('\n');
			const position = { line: before.length - 1, character: before.at(-1)!.length };
			const { labels, items } = await languageServer.completionLabels(file, position, '@');
			expect(labels, site).toEqual(expect.arrayContaining(['@if', '@for-of', '@{ }']));
			expect(
				items.find((item) => item.label === '@if')?.textEdit?.range,
				`${site}: accepting a snippet replaces the typed @`,
			).toEqual({ start: { ...position, character: position.character - 1 }, end: position });
		}
	} finally {
		await languageServer.close();
	}
}, 60_000);
