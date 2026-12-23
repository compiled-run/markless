import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import PicturePage from './picture-page.tsrx';

// Conditions that read a constant of the component body beside state: the branch follows the state all the same.
afterEach(() => cleanup());

const shown = () =>
	[...document.querySelectorAll('[data-picture]')].map((picture) =>
		['[data-chain]', '[data-both]'].map((part) => picture.querySelector(part)!.textContent!.trim()),
	);
const toggle = () => document.querySelectorAll<HTMLElement>('[data-picture] button').forEach((button) => button.click());

async function expectSwitchesBothWays() {
	const before = [['stored-a', 'not both'], ['none', 'not both']];
	expect(shown()).toEqual(before);
	toggle();
	await expect.poll(shown).toEqual([['new', 'both'], ['new', 'not both']]);
	toggle();
	await expect.poll(shown).toEqual(before);
}

test('CSR: a condition over state and a body constant switches both ways', async () => {
	await render(PicturePage);
	await expectSwitchesBothWays();
});

test('SSR resume: a condition over state and a body constant switches both ways', async () => {
	await renderSSR(PicturePage);
	await expectSwitchesBothWays();
});
