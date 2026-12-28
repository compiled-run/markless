import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Votes from './votes.tsui';

// The compiled code around a value once had names of its own, `read`, `run` and `derive`, which hid the author's helpers.
afterEach(() => cleanup());

const shown = () => ['plain', 'loaded'].map((name) => document.querySelector(`[data-${name}]`)?.textContent);

test.each([
	['the browser', () => render(Votes)],
	['the server', () => renderSSR(Votes)],
])('helpers named read, run and derive are called on a page %s draws, and after a press', async (_where, draw) => {
	await draw();
	await expect.poll(shown).toEqual(['1 votes, few', '10, 1 votes']);
	document.querySelector<HTMLElement>('[data-vote]')!.click();
	await expect.poll(shown).toEqual(['2 votes, many', '20, 2 votes']);
});
