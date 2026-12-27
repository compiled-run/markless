import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

// A component hands `me.picture?.src` and `me.picture!.src` of its own prop on: both follow it, in an attribute and in text.
afterEach(() => cleanup());

async function expectBothToFollow(container: ParentNode) {
	const shown = () => [...container.querySelectorAll('b')].map((found) => `${found.textContent} ${found.dataset.src}`);
	await expect.poll(shown).toEqual(['picture-1 picture-1', 'picture-1 picture-1']);
	for (const turn of [2, 3]) {
		container.querySelector<HTMLElement>('[data-next]')!.click();
		await expect.poll(shown).toEqual([`picture-${turn} picture-${turn}`, `picture-${turn} picture-${turn}`]);
	}
}

test('CSR: a prop handed on as `a?.b` or `a!.b` follows the data', async () => {
	await expectBothToFollow((await render(Page)).container as HTMLElement);
});

test('SSR resume: a prop handed on as `a?.b` or `a!.b` follows the data', async () => {
	await expectBothToFollow((await renderSSR(Page)).container);
});
