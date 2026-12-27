import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import TwoValues from './two-values.tsui';

afterEach(cleanup);

const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

// Every text the block shows from now on, each once.
function watchHead(): string[] {
	const seen: string[] = [];
	new MutationObserver(() => {
		const text = document.querySelector('[data-head]')?.textContent?.replace(/\s+/g, ' ').trim();
		if (text && seen.at(-1) !== text) seen.push(text);
	}).observe(document.body, { childList: true, subtree: true, characterData: true });
	return seen;
}

for (const [mode, show] of [
	['CSR', () => render(TwoValues)],
	['SSR', () => renderSSR(TwoValues)],
] as const) {
	test(`${mode}: text of a @try waits for its block when one of two values lands first`, async () => {
		await show();
		const seen = watchHead();
		click('[data-open]');
		await expect.poll(() => seen.at(-1), { timeout: 10_000 }).toContain('author 1');
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(seen).toEqual(['Wait loading #1, look 0', 'Note note 1 (#1) author 1']);
	});

	test(`${mode}: text straight in a shown @pending follows its value`, async () => {
		await show();
		const seen = watchHead();
		click('[data-open]');
		await expect.poll(() => seen.at(-1), { timeout: 10_000 }).toContain('Wait loading');
		click('[data-look]');
		await expect.poll(() => seen, { timeout: 10_000 }).toContain('Wait loading #1, look 1');
		await expect.poll(() => seen.at(-1), { timeout: 10_000 }).toBe('Note note 1 (#1) author 1');
	});

	test(`${mode}: a shown @catch keeps its own text when a value the @try prints changes`, async () => {
		await show();
		click('[data-missing]');
		await expect.poll(() => document.querySelector('[data-head]')?.textContent, { timeout: 10_000 }).toContain('Sorry');
		const seen = watchHead();
		click('[data-missing-next]');
		await new Promise((resolve) => setTimeout(resolve, 500));
		expect(seen.filter((text) => text !== 'Sorry not found' && !text.startsWith('Wait loading'))).toEqual([]);
		expect(document.querySelector('[data-head]')!.textContent).toBe('Sorry not found');
	});
}
