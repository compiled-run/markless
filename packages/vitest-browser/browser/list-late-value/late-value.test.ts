import { afterEach, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup, render } from '../../src/index.ts';
import { LateValue } from './late-value.tsui';

const listCode = 'resume-keyed-repeats-lazy';

// Its own file: only the first page of a file still has to load the list's code.
afterEach(async () => {
	await commands.serveLate(listCode, 0);
	cleanup();
});

test('CSR: a list shows the value that arrived while its code was loading', async () => {
	await commands.serveLate(listCode, 300);
	const { container } = await render(LateValue);
	const page = container as HTMLElement;
	await commands.askedForLate(listCode);
	page.querySelector<HTMLElement>('[data-shelf]')!.click();
	await expect
		.poll(() => page.querySelector('[data-at]')?.textContent, { timeout: 5_000 })
		.toBe('south');
	await expect.poll(() => page.querySelector('[data-items]')?.textContent).toBe('map');
	expect(page.querySelector('[data-at]')?.getAttribute('title')).toBe('south');
	await expect.poll(() => page.querySelector('[data-last]')?.textContent).toBe('Last one');
	expect(page.querySelectorAll('section')).toHaveLength(1);
});
