import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './two-lists-in-row/page.tsui';

// Two instances of one component in a list's row, each with a list of its own: rows drawn again read the props of their own instance.

afterEach(() => cleanup());

/** Each row's field, by its name and text, and whether the row is marked. */
function rowsOf(container: HTMLElement) {
	return Object.fromEntries(
		[...container.querySelectorAll<HTMLElement>('[data-list]')].map((list) => [
			list.dataset.list,
			[...list.children].map((row) => {
				const field = row.querySelector('input')!;
				return `${field.name} ${field.value}${row.querySelector('b') ? ' marked' : ''}`;
			}),
		]),
	);
}

async function rowsKeepTheirOwn(container: HTMLElement) {
	const removeFirst = (list: string) =>
		container.querySelector<HTMLElement>(`[data-list="${list}"] button`)!.click();
	expect(rowsOf(container)).toEqual({
		fruit: ['fruit.0 apple', 'fruit.1 pear'],
		trees: ['trees.0 oak marked', 'trees.1 elm marked', 'trees.2 ash marked'],
	});
	removeFirst('trees');
	const trees = ['trees.0 elm marked', 'trees.1 ash marked'];
	await expect.poll(() => rowsOf(container)).toEqual({ fruit: ['fruit.0 apple', 'fruit.1 pear'], trees });
	removeFirst('fruit');
	await expect.poll(() => rowsOf(container)).toEqual({ fruit: ['fruit.0 pear'], trees });
}

describe('two lists of one component in the row of another list', () => {
	const drawn = {
		CSR: async () => (await render(Page)).container as HTMLElement,
		'SSR resume': async () => (await renderSSR(Page)).container as HTMLElement,
	};
	for (const [how, draw] of Object.entries(drawn)) {
		test(`${how}: a list with a row taken out keeps its own name and marks`, async () => {
			await rowsKeepTheirOwn(await draw());
		});
		test(`${how}: so it does in a row made anew`, async () => {
			const container = await draw();
			container.querySelector<HTMLElement>('[data-again]')!.click();
			await expect.poll(() => container.querySelector('section')?.dataset.made).toBe('1');
			await rowsKeepTheirOwn(container);
		});
	}
});
