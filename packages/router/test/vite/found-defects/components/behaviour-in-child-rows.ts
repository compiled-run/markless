import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

// A page resumes from its own module, before the one of a component it renders: it has to name the runtime that component's rows need.
export const behaviourInChildRows: FoundDefects = {
	files: {
		'lib/LateRows.tsrx': `import { state } from '@markless/core';

export default function LateRows({ greeting }: { readonly greeting: string }) @{
	let rows = state([] as readonly { readonly id: string }[]);

	<div>
		<button type="button" onClick={() => (rows = [{ id: 'a' }, { id: 'b' }])}>Show</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li attach={(node) => { node.dataset.got = \`\${greeting} \${row.id}\`; }}>{row.id}</li>
			}
		</ul>
	</div>
}
`,
		'pages/child-late-rows.tsrx': `import LateRows from '../lib/LateRows.tsrx';

export default function ChildLateRows() @{
	<main><LateRows greeting="hello" /></main>
}
`,
	},
	tests({ visit }) {
		test('a row added to an empty list in a child component runs its attach', async () => {
			await visit('/child-late-rows', async (page) => {
				await page.getByRole('button', { name: 'Show' }).click();
				await expect
					.poll(() => page.locator('li').evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.got)))
					.toEqual(['hello a', 'hello b']);
			});
		});
	},
};
