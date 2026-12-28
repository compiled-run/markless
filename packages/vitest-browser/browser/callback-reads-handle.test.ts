import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import NotesPage from './callback-reads-handle/page.tsui';

// A callback handed to a child reads an element() handle of the component it was written in, in the same row.
afterEach(() => cleanup());

for (const [how, draw] of [
	['CSR', () => render(NotesPage)],
	['SSR', () => renderSSR(NotesPage)],
] as const)
	for (const row of ['a', 'a2', 'c', 'c1'])
		for (const press of ['done', 'later'])
			test(`${how}: ${press} in row ${row}`, async () => {
				const { container } = await draw();
				container.querySelector<HTMLElement>('[data-more]')!.click();
				await expect.poll(() => container.querySelectorAll('[data-note]').length).toBe(6);
				const note = container.querySelector(`[data-note="${row}"]`)!;
				const edit = note.querySelector<HTMLElement>('[data-edit]')!;
				edit.click();
				await expect.poll(() => note.querySelector(`[data-${press}]`)).not.toBeNull();
				note.querySelector<HTMLElement>(`[data-${press}]`)!.click();
				await expect.poll(() => note.querySelector(`[data-${press}]`)).toBeNull();
				expect(document.activeElement).toBe(edit);
				if (press === 'later') expect(container.querySelector('output')!.textContent).toBe(row);
			});
