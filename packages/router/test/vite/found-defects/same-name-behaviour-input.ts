import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from './shared-app.ts';

// Two components of one file each name a value `label` and hand it to a behaviour.
const files = {
	'lib/same-name/mark.ts': `export const mark = (first: string) => (element: HTMLElement) => {
	const update = (next: string) => {
		element.dataset.has = String(next);
	};
	update(first);
	return { update };
};
`,
	'lib/same-name/pair.tsui': `import { computed, state } from '@markless/core';
import { mark } from './mark.ts';

export function Counted({ word }: { readonly word: string }) @{
	let count = state(0);
	const label = computed(() => \`\${word} \${count}\`);
	<button type="button" id="counted" attach={mark(label)} onClick={() => count++}>{label}</button>
}

export function Loud({ word }: { readonly word: string }) @{
	const label = computed(() => word.toUpperCase());
	<p id="loud" attach={mark(label)}>{label}</p>
}
`,
	'pages/same-name-start.tsui': `import { Link } from '@markless/router';

export default function Start() @{
	<main><Link href="/same-name">there</Link></main>
}
`,
	'pages/same-name.tsui': `import { state } from '@markless/core';
import { Link } from '@markless/router';
import { Counted, Loud } from '../lib/same-name/pair.tsui';

export default function SameName() @{
	const word = state('tea');
	<main><Counted word={word} /><Loud word={word} /><Link href="/same-name-start">start</Link></main>
}
`,
};

function tests({ visit }: SharedApp) {
	test('a behaviour gets the value its own component names, on a first load and after a change of page', async () => {
		await visit('/same-name', async (page) => {
			for (const load of ['first load', 'change of page']) {
				const has = (id: string) => page.locator(`#${id}`).getAttribute('data-has');
				await expect.poll(() => has('counted'), { message: load }).toBe('tea 0');
				await expect.poll(() => has('loud'), { message: load }).toBe('TEA');
				await page.click('#counted');
				await expect.poll(() => has('counted'), { message: load }).toBe('tea 1');
				expect(await has('loud'), load).toBe('TEA');
				await page.click('text=start');
				await page.click('text=there');
			}
		});
	});
}

export const sameNameBehaviourInput: FoundDefects = { files, tests };
