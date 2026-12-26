import { expect, test } from 'vitest';
import type { FoundDefects } from './shared-app.ts';

// Each file holds another component first, so a name that is not followed draws `wrong`.
const card = `import { state } from '@markless/core';
export function First() @{ <i>wrong</i> }
function Card({ name }: { readonly name: string }) @{
	let count = state(0);
	<button data-t={name} onClick={() => count++}>{name} {count}</button>
}
`;
const names = ['list', 'default', 'const', 'namespace', 'barrel', 'star', 'handed', 'same'];

export const exportedNames: FoundDefects = {
	files: {
		'lib/exported/list.tsui': `${card}export { Card as Listed };`,
		'lib/exported/default.tsui': `${card}export default Card;`,
		'lib/exported/const.tsui': `${card}export const Renamed = Card;`,
		'lib/exported/barrel.ts': `export { Listed as Barrel } from './list.tsui';`,
		'lib/exported/star.ts': `export * from './const.tsui';`,
		'lib/exported/handed.tsui': `import { Listed } from './list.tsui';
export function Zero() @{ <i>wrong</i> }
export { Listed as Handed };`,
		'lib/exported/same.tsui': `${card}const Row = Card;
export function Same() @{ <Row name="same" /> }`,
		'pages/exported-names.tsui': `import { Listed } from '../lib/exported/list.tsui';
import Defaulted from '../lib/exported/default.tsui';
import { Renamed } from '../lib/exported/const.tsui';
import * as parts from '../lib/exported/list.tsui';
import { Barrel } from '../lib/exported/barrel.ts';
import { Renamed as Starred } from '../lib/exported/star.ts';
import { Handed } from '../lib/exported/handed.tsui';
import { Same } from '../lib/exported/same.tsui';
export default function Page() @{
	<main>
		<Listed name="list" />
		<Defaulted name="default" />
		<Renamed name="const" />
		<parts.Listed name="namespace" />
		<Barrel name="barrel" />
		<Starred name="star" />
		<Handed name="handed" />
		<Same />
	</main>
}`,
	},
	tests({ visit }) {
		test('a component exported after its declaration is the one a page draws, and its button works', async () => {
			await visit('/exported-names', async (page) => {
				expect(await page.locator('main > *').allInnerTexts()).toEqual(names.map((name) => `${name} 0`));
				for (const name of names) await page.locator(`[data-t="${name}"]`).click();
				await expect
					.poll(() => page.locator('main > *').allInnerTexts())
					.toEqual(names.map((name) => `${name} 1`));
			});
		});
	},
};
