import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import Page from './rl-page.tsui';

afterEach(() => cleanup());

for (const mode of ['SSR', 'CSR'] as const)
	test.each([
		['max', 'up', '150'],
		['type', 'up', '150'],
		['number', 'up', '150'],
		['spread', 'up', '150'],
		['row', 'up', '150'],
		['min', 'down', '15'],
	])(`${mode}: a value and its limit that change together both arrive: %s`, async (name, press, after) => {
		const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		const field = () => container.querySelector<HTMLInputElement>(`[data-case="${name}"]`)!;
		expect(field().value).toBe('40');
		await userEvent.click(container.querySelector(`[data-press="${press}"]`)!);
		await expect.poll(() => container.querySelector('output')!.textContent).toBe(after);
		await expect.poll(() => field().value).toBe(after);
	});
