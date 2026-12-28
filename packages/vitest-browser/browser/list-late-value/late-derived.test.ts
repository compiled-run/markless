import { afterEach, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup, render } from '../../src/index.ts';
import { LateDerived } from './late-derived.tsui';

const listCode = 'resume-keyed-repeats-lazy';

// Its own file: only the first page of a file still has to load the list's code.
afterEach(async () => {
	await commands.serveLate(listCode, 0);
	cleanup();
});

test('CSR: text beside a list over a value derived from a late one shows that value', async () => {
	await commands.serveLate(listCode, 300);
	const { container } = await render(LateDerived);
	const page = container as HTMLElement;
	await commands.askedForLate(listCode);
	page.querySelector<HTMLElement>('[data-shelf]')!.click();
	await expect
		.poll(() => page.querySelector('[data-at]')?.textContent, { timeout: 5_000 })
		.toBe('south');
	await expect.poll(() => page.querySelector('[data-items]')?.textContent).toBe('ma');
	expect(page.querySelector('[data-at]')?.getAttribute('title')).toBe('south');
	await expect.poll(() => page.querySelector('[data-last]')?.textContent).toBe('Last one');
	expect(page.querySelectorAll('section')).toHaveLength(1);
});
