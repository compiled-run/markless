import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup, render } from '../../../src/index.ts';
import { Nested } from './nested.tsui';

// Its own file, so the press finds the component's code not loaded yet, as a visitor on a slow line does.
beforeAll(() => commands.serveLate('nested', 400));
afterAll(() => commands.serveLate('nested', 0));
afterEach(() => cleanup());

test('a rejection whose @catch code arrives late never shows in the outer @catch on the way to the inner one', async () => {
	const { container } = await render(Nested);
	const has = (selector: string) => container.querySelector(selector) !== null;
	await expect
		.poll(() => container.querySelector('[data-days]')?.textContent, { timeout: 5_000 })
		.toBe('9');
	await expect.poll(() => has('[data-inline-save]'), { timeout: 5_000 }).toBe(true);

	const shown: string[] = [];
	const watcher = new MutationObserver(() => {
		if (has('[data-outer-failed]')) shown.push('outer');
		if (has('[data-inner-failed]')) shown.push('inner');
	});
	watcher.observe(container, { subtree: true, childList: true });
	const pressed = performance.now();
	container.querySelector<HTMLElement>('[data-inline-save]')!.click();
	await expect
		.poll(() => has('[data-inner-failed]') || has('[data-outer-failed]'), { timeout: 5_000 })
		.toBe(true);
	expect(performance.now() - pressed).toBeGreaterThan(400);
	await expect
		.poll(() => container.querySelector('[data-inner-note]')?.textContent)
		.toBe('inline');
	watcher.disconnect();

	expect(new Set(shown)).toEqual(new Set(['inner']));
	expect(container.querySelector('[data-inner-failed]')?.textContent).toBe('could not save 9');
	expect(container.querySelector('[data-days]')?.textContent).toBe('9');
});
