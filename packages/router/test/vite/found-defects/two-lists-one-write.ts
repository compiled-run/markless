import { expect, test } from 'vitest';
import type { FoundDefects } from './shared-app.ts';

const box = `import { shared, state } from '@markless/core';
export const box = shared(() => {
	let items = state([{ id: 1, on: true }, { id: 2, on: false }]);
	return { items, toggle(id: number) { items = items.map((each) => (each.id === id ? { ...each, on: !each.on } : each)); } };
});
`;

// One write changes two lists, and each row that opens holds a component with a list of its own.
export const twoListsOneWrite: FoundDefects = {
	files: {
		'lib/two-lists/box.tsrx': box,
		'lib/two-lists/tick.tsrx': `export default function Tick() @{ <i><button type="button" onClick={() => {}}></button>*</i> }\n`,
		'lib/two-lists/line.tsrx': `import { box } from './box.tsrx';
import Tick from './tick.tsrx';
export default function Line() @{ const store = box(); <u>@for (const row of store.items; key row.id) { <Tick /> }</u> }
`,
		'lib/two-lists/panel.tsrx': `import { box } from './box.tsrx';
import Line from './line.tsrx';
export default function Panel() @{
	const store = box();
	<div>@for (const one of store.items; key one.id) {
		<section>@if (one.on) { <Line /> } @else { <button type="button" data-open onClick={() => store.toggle(one.id)}>off</button> }</section>
	}</div>
}
`,
		'pages/two-lists-copies.tsrx': `import Panel from '../lib/two-lists/panel.tsrx';
export default function Page() @{ <main><Panel /><div><Panel /></div></main> }
`,
		'pages/two-lists-beside.tsrx': `import Line from '../lib/two-lists/line.tsrx';
import Panel from '../lib/two-lists/panel.tsrx';
export default function Page() @{ <main><Line /><Panel /></main> }
`,
	},
	tests({ visit }) {
		test.each([
			['two copies of a list', '/two-lists-copies', '**off**off', '********'],
			['a list beside a component its rows open', '/two-lists-beside', '****off', '******'],
		])('%s draw every row one write opens', async (_shape, path, served, opened) => {
			await visit(path, async (page) => {
				const shown = async () => (await page.locator('main').textContent())?.replace(/\s+/g, '');
				await expect.poll(shown).toBe(served);
				await page.locator('[data-open]').first().click();
				await expect.poll(shown).toBe(opened);
			});
		});
	},
};
