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
		'lib/two-lists/box.tsui': box,
		'lib/two-lists/tick.tsui': `export default function Tick() @{ <i><button type="button" onClick={() => {}}></button>*</i> }\n`,
		'lib/two-lists/line.tsui': `import { box } from './box.tsui';
import Tick from './tick.tsui';
export default function Line() @{ const store = box(); <u>@for (const row of store.items; key row.id) { <Tick /> }</u> }
`,
		'lib/two-lists/panel.tsui': `import { box } from './box.tsui';
import Line from './line.tsui';
export default function Panel() @{
	const store = box();
	<div>@for (const one of store.items; key one.id) {
		<section>@if (one.on) { <Line /> } @else { <button type="button" data-open onClick={() => store.toggle(one.id)}>off</button> }</section>
	}</div>
}
`,
		'pages/two-lists-copies.tsui': `import Panel from '../lib/two-lists/panel.tsui';
export default function Page() @{ <main><Panel /><div><Panel /></div></main> }
`,
		'pages/two-lists-beside.tsui': `import Line from '../lib/two-lists/line.tsui';
import Panel from '../lib/two-lists/panel.tsui';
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
