import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';

// The component that holds the state is placed by another component of its file, and hands the state on through two more.
const files = {
	'lib/same-file-owner/panel.tsrx': `import type { Children } from '@markless/core';

export function Panel({ open, id, children }: { readonly open: boolean; readonly id: string; readonly children?: Children }) @{
	<section data-panel={id} hidden={!open}>{children}</section>
}

export function Confirm({ open, id, onClose }: { readonly open: boolean; readonly id: string; readonly onClose: () => void }) @{
	<Panel open={open} id={id}><button data-close={id} onClick={onClose}>close</button></Panel>
}
`,
	'lib/same-file-owner/settings.tsrx': `import { state } from '@markless/core';
import { Confirm } from './panel.tsrx';

export function Settings({ name }: { readonly name: string }) @{
	<div><h2>{name}</h2><Remove name={name} /></div>
}

function Remove({ name }: { readonly name: string }) @{
	let asking = state(false);
	<div>
		<button type="button" data-ask onClick={() => (asking = true)}>ask</button>
		<Confirm open={asking} id={name} onClose={() => (asking = false)} />
	</div>
}
`,
	'pages/same-file-owner-start.tsrx': `import { Link } from '@markless/router';

export default function Start() @{
	<main><Link href="/same-file-owner">there</Link></main>
}
`,
	'pages/same-file-owner.tsrx': `import { state } from '@markless/core';
import { Link } from '@markless/router';
import { Settings } from '../lib/same-file-owner/settings.tsrx';

export default function SameFileOwner() @{
	const name = state('first');
	<main><Settings name={name} /><Link href="/same-file-owner-start">start</Link></main>
}
`,
};

function tests({ visit }: SharedApp) {
	test('state handed on through two imported components reaches the last one, on a first load and after a change of page', async () => {
		await visit('/same-file-owner', async (page) => {
			for (const load of ['first load', 'change of page']) {
				const shows = (open: boolean) => expect.poll(() => page.locator('[data-panel]').isVisible(), { message: load }).toBe(open);
				await shows(false);
				await page.click('[data-ask]');
				await shows(true);
				await page.click('[data-close]');
				await shows(false);
				await page.click('text=start');
				await page.click('text=there');
			}
		});
	});
}

export const stateThroughSameFileOwner: FoundDefects = { files, tests };
