import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup, render } from '../../../src/index.ts';
import LateList from './abr-late-list.tsui';

// The code of the list beside the @try arrives after both show, as on a first visit.
beforeAll(() => commands.serveLate('resume-arm-keyed-repeats', 400));
afterAll(() => commands.serveLate('resume-arm-keyed-repeats', 0));
afterEach(cleanup);

const shown = () => [...document.querySelectorAll('[data-found]')].map((node) => node.textContent);

test('waiting for async content covers a @try in an @if whose list code is still loading', async () => {
	const screen = await render(LateList);
	document.querySelector<HTMLElement>('[data-open]')!.click();
	await expect.poll(() => document.querySelector('[data-found-wait]')).not.toBeNull();

	await (screen.runtime.runtime as { whenAsyncBoundariesSettled: () => Promise<void> }).whenAsyncBoundariesSettled();
	const afterWait = shown();

	// The late code must have arrived before the route that delays it is taken down.
	await expect.poll(shown, { timeout: 5_000 }).toEqual(['found']);
	expect(afterWait).toEqual(['found']);
});
