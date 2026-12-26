import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from './shared-app.ts';

// A component wraps a dialog, and another component holds that one's owner: Escape runs the callback the wrapper was given.
const files = {
	'lib/wrapped-dialog/dialog.tsui': `import type { Children } from '@markless/core';
import { modal } from '@markless/ui';

export function Dialog({ open, onChange, children }: { readonly open: boolean; readonly onChange: (open: boolean) => void; readonly children?: Children }) @{
	<modal.root open={open} onChange={onChange}>
		<modal.backdrop><modal.content>{children}</modal.content></modal.backdrop>
	</modal.root>
}
`,
	'lib/wrapped-dialog/opener.tsui': `import { state } from '@markless/core';
import { Dialog } from './dialog.tsui';

export function Opener({ list }: { readonly list: { readonly rows: readonly string[] } }) @{
	let open = state(false);
	let seen = state('');
	const start = () => {
		seen = \`\${seen}opened \${list.rows.length};\`;
		open = true;
	};
	<div>
		<button type="button" data-open onClick={start}>open</button>
		<output>{seen}</output>
		<Dialog open={open} onChange={(next) => { seen = \`\${seen}changed \${next} \${list.rows.length};\`; open = next; }}><b>inside</b></Dialog>
	</div>
}
`,
	'lib/wrapped-dialog/bar.tsui': `import { Opener } from './opener.tsui';

export function Bar({ list }: { readonly list: { readonly rows: readonly string[] } }) @{
	<nav><Opener list={list} /></nav>
}
`,
	'pages/wrapped-dialog-start.tsui': `import { Link } from '@markless/router';

export default function Start() @{
	<main><Link href="/wrapped-dialog">there</Link></main>
}
`,
	'pages/wrapped-dialog.tsui': `import { state } from '@markless/core';
import { Link } from '@markless/router';
import { Bar } from '../lib/wrapped-dialog/bar.tsui';

export default function WrappedDialog() @{
	const list = state({ rows: ['a', 'b'] });
	<main><Bar list={list} /><Link href="/wrapped-dialog-start">start</Link></main>
}
`,
};

function tests({ visit }: SharedApp) {
	test('Escape in a wrapped dialog runs the callback its wrapper was given, on a first load and after a change of page', async () => {
		await visit('/wrapped-dialog', async (page) => {
			for (const load of ['first load', 'change of page']) {
				await page.click('[data-open]');
				await expect.poll(() => page.locator('output').textContent(), { message: load }).toBe('opened 2;');
				await expect.poll(() => page.locator('dialog, [role=dialog]').first().isVisible(), { message: load }).toBe(true);
				await page.keyboard.press('Escape');
				await expect.poll(() => page.locator('output').textContent(), { message: load }).toBe('opened 2;changed false 2;');
				await expect.poll(() => page.locator('dialog, [role=dialog]').first().isVisible(), { message: load }).toBe(false);
				await page.click('text=start');
				await page.click('text=there');
			}
		});
	});
}

export const wrappedDialogEscape: FoundDefects = { files, tests };
