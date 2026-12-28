import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import OpenTalksPage from './reply-text-renews/open-page.tsui';
import TalksPage from './reply-text-renews/page.tsui';

// New text under unchanged keys reaches a list inside a row of a list inside a row.
afterEach(() => cleanup());

const texts = (container: Element) => [...container.querySelectorAll('[data-note]')].map((note) => `${note.getAttribute('data-note')} ${note.textContent}`);

for (const [how, draw] of [
	['replies in an @if, CSR', () => render(TalksPage)],
	['replies in an @if, SSR', () => renderSSR(TalksPage)],
	['replies in the row, CSR', () => render(OpenTalksPage)],
	['replies in the row, SSR', () => renderSSR(OpenTalksPage)],
] as const)
	for (const rows of [['a'], ['a', 'c']])
		test(`${how}: every note of ${rows.join(', ')} shows its new words`, async () => {
			const { container } = await draw();
			if (rows.length > 1) container.querySelector<HTMLElement>('[data-more]')!.click();
			await expect.poll(() => container.querySelectorAll('[data-note]').length).toBe(rows.length * 3);
			container.querySelector<HTMLElement>('[data-renew]')!.click();
			await expect.poll(() => texts(container)).toEqual(rows.flatMap((id) => [id, `${id}1`, `${id}2`]).map((id) => `${id} new words`));
		});
