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
const names = ['list', 'default', 'const', 'namespace', 'barrel', 'star', 'handed', 'same', 'parts', 'imported'];
const values = ['array 1', 'map 1', 'record First,Card', 'route /card', 'function object', 'body 1'];

export const exportedNames: FoundDefects = {
	files: {
		'lib/exported/list.tsrx': `${card}export { Card as Listed };`,
		'lib/exported/default.tsrx': `${card}export default Card;`,
		'lib/exported/const.tsrx': `${card}export const Renamed = Card;`,
		'lib/exported/barrel.ts': `export { Listed as Barrel } from './list.tsrx';`,
		'lib/exported/star.ts': `export * from './const.tsrx';`,
		'lib/exported/handed.tsrx': `import { Listed } from './list.tsrx';
export function Zero() @{ <i>wrong</i> }
export { Listed as Handed };`,
		'lib/exported/same.tsrx': `${card}const Row = Card;
export function Same() @{ <Row name="same" /> }`,
		'lib/exported/parts.tsrx': `${card}const parts = { Row: Card };
export function Parts() @{ <parts.Row name="parts" /> }`,
		'lib/exported/imported.tsrx': `import { Listed } from './list.tsrx';
const Row = Listed;
export function Imported() @{ <Row name="imported" /> }`,
		'lib/exported/values.tsrx': `${card}const list = [Card];
const byName = new Map([['card', Card]]);
const record: Record<string, unknown> = { First, Card };
export const routes = [{ path: '/card', page: Card }];
const pick = () => Card;
export function Values() @{
	const own = [Card];
	<ul>
		<li>array {list.length}</li>
		<li>map {byName.size}</li>
		<li>record {Object.keys(record).join()}</li>
		<li>route {routes[0].path}</li>
		<li>function {typeof pick()}</li>
		<li>body {own.length}</li>
	</ul>
}`,
		'lib/exported/picked.tsrx': `import { state } from '@markless/core';
import { Listed } from './list.tsrx';
import * as cards from './const.tsrx';
${card.slice(card.indexOf('export function First'))}
const list = [First, Card];
const by = { listed: Listed, deep: [Card] };
const One = list[1];
export function Picked() @{
	const Own = list[1];
	const Imported = by.listed;
	const Deep = by.deep[0];
	const Part = cards.Renamed;
	let open = state(false);
	<div>
		<One name="module" />
		<Own name="own" />
		<Imported name="map" />
		<Deep name="deep" />
		<Part name="part" />
		<i data-open onClick={() => { open = !open; }}>open</i>
		@if (open) { <Own name="later" /> }
	</div>
}`,
		'pages/component-picks.tsrx': `import { Picked } from '../lib/exported/picked.tsrx';
export default function Page() @{ <main><Picked /></main> }`,
		'pages/component-values.tsrx': `import { Values } from '../lib/exported/values.tsrx';
export default function Page() @{ <main><Values /></main> }`,
		'pages/exported-names.tsrx': `import { Listed } from '../lib/exported/list.tsrx';
import Defaulted from '../lib/exported/default.tsrx';
import { Renamed } from '../lib/exported/const.tsrx';
import * as parts from '../lib/exported/list.tsrx';
import { Barrel } from '../lib/exported/barrel.ts';
import { Renamed as Starred } from '../lib/exported/star.ts';
import { Handed } from '../lib/exported/handed.tsrx';
import { Same } from '../lib/exported/same.tsrx';
import { Parts } from '../lib/exported/parts.tsrx';
import { Imported } from '../lib/exported/imported.tsrx';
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
		<Parts />
		<Imported />
	</main>
}`,
	},
	tests({ visit }) {
		test('a component held as a value is there when the code of its file runs', async () => {
			await visit('/component-values', async (page) => {
				expect(await page.locator('li').allInnerTexts()).toEqual(values);
			});
		});
		test('a component picked from a list or an object the file writes out is drawn, and its button works', async () => {
			await visit('/component-picks', async (page) => {
				const picks = ['module', 'own', 'map', 'deep', 'part'];
				const shown = () => page.locator('[data-t]').allInnerTexts();
				expect(await shown()).toEqual(picks.map((name) => `${name} 0`));
				await page.locator('[data-open]').click();
				await expect.poll(shown).toEqual([...picks, 'later'].map((name) => `${name} 0`));
				for (const name of [...picks, 'later']) await page.locator(`[data-t="${name}"]`).click();
				await expect.poll(shown).toEqual([...picks, 'later'].map((name) => `${name} 1`));
			});
		});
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
