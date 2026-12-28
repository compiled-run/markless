import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import InPlacePage from './row-returns-with-draft/in-place.tsui';
import MovedPage from './row-returns-with-draft/moved.tsui';

// A comment given up and begun again on the same line: the row returns under its key, with an @if whose component owns a value.
afterEach(() => cleanup());

const pages = [
	['in place CSR', () => render(InPlacePage)],
	['in place SSR', () => renderSSR(InPlacePage)],
	['moved by an attach CSR', () => render(MovedPage)],
	['moved by an attach SSR', () => renderSSR(MovedPage)],
] as const;

for (const [name, draw] of pages)
	for (const isGoneFirst of [true, false])
		test(`${name}: the second draft works, its content taken away ${isGoneFirst ? 'before' : 'after'} its row leaves`, async () => {
			const { container } = await draw();
			const press = (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click();
			const isHeld = () => container.querySelector<HTMLButtonElement>('[data-keep]')?.disabled;
			const type = (words: string) => {
				const box = container.querySelector('textarea')!;
				box.value = words;
				box.dispatchEvent(new InputEvent('input', { bubbles: true }));
			};
			press('begin');
			await expect.poll(isHeld).toBe(true);
			// The page's first new row shows a moment before it answers; only the second draft is typed once.
			await expect.poll(() => (type('never mind'), isHeld())).toBe(false);
			const first = container.querySelector('[data-spot]')!;
			if (isGoneFirst) first.remove();
			press('drop');
			if (!isGoneFirst) first.remove();
			await expect.poll(() => container.querySelector('[data-spot]')).toBeNull();
			press('begin');
			await expect.poll(isHeld).toBe(true);
			type('Why?');
			await expect.poll(isHeld).toBe(false);
			press('keep');
			await expect.poll(() => container.querySelector('[data-spot]')?.textContent).toBe('Why?');
			expect(first.querySelector('p')).toBeNull();
		});
