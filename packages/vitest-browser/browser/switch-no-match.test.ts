import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import CardPage from './switch-no-match/card.tsui';

afterEach(() => cleanup());

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: an @switch no case matches shows nothing, also while the @if around its component closes`, async () => {
		const errors: unknown[] = [];
		const note = (event: ErrorEvent | PromiseRejectionEvent) => {
			event.preventDefault();
			errors.push('reason' in event ? event.reason : event.error);
		};
		addEventListener('error', note);
		addEventListener('unhandledrejection', note);
		const { container } = await (mode === 'CSR' ? render(CardPage) : renderSSR(CardPage));
		const press = (name: string) => container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();
		const card = () => container.querySelector('[data-card]')?.textContent?.replace(/\s+/g, '');
		await expect.poll(card).toBe('+One');
		press('close');
		await expect.poll(card).toBeUndefined();
		press('press');
		await expect.poll(() => container.querySelector('[data-press]')?.textContent).toBe('1');
		press('open');
		await expect.poll(card).toBe('-Two');
		press('other');
		await expect.poll(card).toBe('Three');
		press('open');
		await expect.poll(card).toBe('-Two');
		removeEventListener('error', note);
		removeEventListener('unhandledrejection', note);
		expect(errors).toEqual([]);
	});
