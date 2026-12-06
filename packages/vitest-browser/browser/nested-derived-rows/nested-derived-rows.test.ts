import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import BoardPage from './board-page.tsrx';
import LibraryPage from './library-page.tsrx';

// A nested @for whose list is computed per enclosing row from page state shows rows that arrive after load.
afterEach(() => cleanup());

const modes = ['SSR', 'CSR'] as const;

const shelves = (container: ParentNode) =>
	[...container.querySelectorAll<HTMLElement>('article')]
		.map(
			(shelf) =>
				`${shelf.dataset.shelf}:${[...shelf.querySelectorAll('li')].map((row) => row.textContent).join(',')}`,
		)
		.join(' ');

const lanes = (container: ParentNode) =>
	[...container.querySelectorAll<HTMLElement>('[data-lane]')]
		.map(
			(lane) =>
				`${lane.dataset.lane}:${[...lane.querySelectorAll('a')].map((card) => `${card.textContent}@${card.getAttribute('href')}`).join(',')}`,
		)
		.join(' ');

for (const mode of modes) {
	test(`${mode}: rows of a per-row filtered list follow the outer and inner state`, async () => {
		const { container } = await (mode === 'SSR' ? renderSSR(LibraryPage) : render(LibraryPage));
		const click = (id: string) => container.querySelector<HTMLButtonElement>(`#${id}`)!.click();
		expect(shelves(container)).toBe('s1:A');
		const served = container.querySelector('li');
		click('shelf');
		await expect.poll(() => shelves(container)).toBe('s1:A s2:');
		click('book');
		await expect.poll(() => shelves(container)).toBe('s1:A,C s2:B');
		expect(container.querySelector('li')).toBe(served);
		click('move');
		await expect.poll(() => shelves(container)).toBe('s1:C s2:A,B');
	});

	test(`${mode}: a shared list filtered per row of another shared list shows rows loaded after resume`, async () => {
		const { container } = await (mode === 'SSR' ? renderSSR(BoardPage) : render(BoardPage));
		expect(lanes(container)).toBe('');
		container.querySelector<HTMLButtonElement>('#load')!.click();
		await expect
			.poll(() => lanes(container))
			.toBe('todo:Write@/card/1,Test@/card/3 done:Read@/card/2');
	});
}
