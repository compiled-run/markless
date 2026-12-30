import { afterEach, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup, render } from '../../src/index.ts';
import { Nested } from './nested.tsui';

// Its own file: only the first page of a file still has to load the block's code.
afterEach(async () => {
	await commands.serveLate('nested.tsui:symbol', 0);
	cleanup();
});

test('CSR: a @try inside another is drawn once, and a rejection from its first press shows in its @catch', async () => {
	await commands.serveLate('nested.tsui:symbol', 150);
	const drawn = new Set<HTMLElement>();
	const observer = new MutationObserver(() => {
		const button = document.querySelector<HTMLElement>('[data-local-save]');
		if (!button || drawn.has(button)) return;
		drawn.add(button);
		if (drawn.size === 1) button.click();
	});
	observer.observe(document.body, { childList: true, subtree: true });
	try {
		await render(Nested);
		await expect
			.poll(() => document.querySelector('[data-inner-failed]')?.textContent, { timeout: 5_000 })
			.toBe('could not save 9');
		expect(drawn.size).toBe(1);
		expect(document.querySelector('[data-outer-failed]')).toBeNull();
	} finally {
		observer.disconnect();
	}
});
