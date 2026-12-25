import { expect, test } from 'vitest';
import { buildSemanticGraph, lowerStateAccess } from '../src/index.ts';

async function unresolved(source: string) {
	const semanticGraph = await buildSemanticGraph({ filename: 'src/page.tsrx', source });
	return lowerStateAccess({ semanticGraph })
		.diagnostics.filter(({ code }) => code === 'MARKLESS_STATE_UNRESOLVED_WRITE')
		.map(({ source: target }) => target);
}

const page = (write: string, shown = '', module = '') => `
import { computed, state } from '@markless/core';
${module}
export function Page() @{
	let open = state(true);
	let rows = state([{ id: 1 }]);
	<main>
		<button onClick={() => { ${write}; open = !open; rows = [...rows, { id: 2 }]; }}>go</button>
		${shown}
	</main>
}`;

test.each([
	["document.cookie = 'a=1'"],
	["document.title = 'red'"],
	["window.location.href = '/next'"],
	["location.hash = 'x'"],
	["localStorage.theme = 'dark'"],
	["localStorage['theme'] = 'dark'"],
	["document.documentElement.dataset.theme = 'dark'"],
	['delete document.body.dataset.theme'],
	["(document as any).title = 'red'"],
])('%s in a handler gets no warning when nothing shows it', async (write) => {
	expect(await unresolved(page(write))).toEqual([]);
});

const BUTTON = "<b onClick={() => { document.title = 'red'; }}>go</b>";
test.each([
	['an @if', `@if (open) { ${BUTTON} }`],
	['a list row', `@for (const row of rows; key row.id) { ${BUTTON} }`],
	['an @try', `@try { ${BUTTON} } @catch { <p>no</p> }`],
	['an attach function', "<p attach={(node: HTMLElement) => { node.onclick = () => { document.title = 'red'; }; }}>x</p>"],
])('a write to document in %s gets no warning', async (_name, shown) => {
	expect(await unresolved(page('open = open', shown))).toEqual([]);
});

test.each([
	['markup', '<p>{document.title}</p>', ''],
	['markup through window', '<p>{window.document.title}</p>', ''],
	['an attribute', '<p title={document.title}>x</p>', ''],
	['a function the markup calls', '<p>{titleNow()}</p>', 'const titleNow = () => document.title;'],
	['an @if', "@if (document.title === 'red') { <p>red</p> }", ''],
	['a function given the whole document', '<p>{read(document)}</p>', 'const read = (from: Document) => from.title;'],
])('a write to document.title keeps its warning when %s reads it', async (_name, shown, module) => {
	expect(await unresolved(page("document.title = 'red'", shown, module))).toEqual(['document.title']);
});

test('a write to document.title keeps its warning when a computed reads it', async () => {
	expect(
		await unresolved(`
import { computed } from '@markless/core';
export function Page() @{
	const title = computed(() => document.title);
	<button onClick={() => { document.title = 'red'; }}>{title}</button>
}`),
	).toEqual(['document.title']);
});

test('a read of another part of the document changes nothing', async () => {
	expect(await unresolved(page("document.cookie = 'a=1'", '<p>{document.title}</p>'))).toEqual([]);
});

test.each([
	['an undeclared name', "host.title = 'red'", ''],
	['an imported object', "store.title = 'red'", "import { store } from './store.ts';"],
	['an imported object named like a browser one', "location.title = 'red'", "import { location } from './store.ts';"],
])('a write to %s keeps its warning', async (_name, write, module) => {
	expect(await unresolved(page(write, '', module))).toHaveLength(1);
});
