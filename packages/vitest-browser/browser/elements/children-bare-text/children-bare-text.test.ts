import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import ChildrenBareTextPage from './page.tsui';

// A computed passed as a bare text child of a component follows its state, whatever sibling comes after it.
afterEach(() => cleanup());

function texts(): Record<string, string> {
	const cases: Record<string, string> = {};
	for (const box of document.querySelectorAll('[data-case]'))
		cases[box.getAttribute('data-case')!] = box.querySelector('[data-box]')!.textContent!;
	return cases;
}

function want(picked: string) {
	return {
		alone: `Picked ${picked}`,
		'component-after': `Picked ${picked}*`,
		'element-after': `Picked ${picked}!`,
		wrapped: `Picked ${picked}*`,
		'component-before': `*Picked ${picked}`,
		'static-text': `Now: ${picked}!*`,
	};
}

async function textsFollow() {
	expect(texts()).toEqual(want('one'));
	document.querySelector('button')!.click();
	await expect.poll(texts).toEqual(want('two'));
	document.querySelector('button')!.click();
	await expect.poll(texts).toEqual(want('one'));
}

test('CSR: a bare computed text child of a component follows its state', async () => {
	await render(ChildrenBareTextPage);
	await textsFollow();
});

test('SSR: a bare computed text child of a component follows its state after resume', async () => {
	await renderSSR(ChildrenBareTextPage);
	await textsFollow();
});
