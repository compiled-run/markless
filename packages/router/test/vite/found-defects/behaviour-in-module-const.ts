import { expect, test } from 'vitest';
import type { FoundDefects } from './shared-app.ts';

// A behaviour made by a factory and held in a module const of the page's own file starts and updates after resume.
export const behaviourInModuleConst: FoundDefects = {
	files: {
		'lib/list-of.ts': `export const listOf = <A, B>(html: (a: A, b: B) => string) => (a: A, b: B) => (el: HTMLElement) => {
	el.innerHTML = html(a, b);
	return {
		update(nextA: A, nextB: B) {
			el.innerHTML = html(nextA, nextB);
		},
	};
};

export const tag = (name: string) => (el: HTMLElement) => {
	el.dataset.tag = name;
};
`,
		'pages/module-factory.tsui': `import { state } from '@markless/core';
import { listOf, tag } from '../lib/list-of.ts';

const drawNames = listOf((names: string[], extra: string) =>
	names.map((name) => \`<li>\${name}</li>\`).join('') + (extra ? \`<li>\${extra}</li>\` : ''),
);
const tagged = tag('ready');
const mark = (el: HTMLElement) => {
	el.dataset.from = location.pathname;
};

export default function ModuleFactory() @{
	let names = state(['ada']);
	let extra = state('');

	<main attach={tagged}>
		<p attach={mark}>marked</p>
		<ul attach={drawNames(names, extra)}></ul>
		<button onClick={() => (names = [...names, 'grace'])}>Add</button>
		<button onClick={() => (extra = 'more')}>More</button>
	</main>
}
`,
	},
	tests({ visit }) {
		test('a behaviour held in a module const of the page draws, updates and leaves the handlers running', async () => {
			await visit('/module-factory', async (page) => {
				await expect
					.poll(() => page.locator('main').getAttribute('data-tag'))
					.toBe('ready');
				await expect
					.poll(() => page.locator('p').getAttribute('data-from'))
					.toBe('/module-factory');
				await expect.poll(() => page.locator('li').allTextContents()).toEqual(['ada']);
				await page.getByRole('button', { name: 'Add' }).click();
				await expect
					.poll(() => page.locator('li').allTextContents())
					.toEqual(['ada', 'grace']);
				await page.getByRole('button', { name: 'More' }).click();
				await expect
					.poll(() => page.locator('li').allTextContents())
					.toEqual(['ada', 'grace', 'more']);
			});
		});
	},
};
