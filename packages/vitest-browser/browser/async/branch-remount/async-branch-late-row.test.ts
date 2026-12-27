import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup, render } from '../../../src/index.ts';
import LateRows from './abr-late-rows.tsui';

// The code that registers a new row arrives after the row shows, as on a first visit.
beforeAll(() => commands.serveLate('resume-commit-arm', 400));
afterAll(() => commands.serveLate('resume-commit-arm', 0));
afterEach(cleanup);

const shown = () => [...document.querySelectorAll('[data-entry]')].map((node) => node.textContent);

test('waiting for async content covers a @try in a new row whose code is still loading', async () => {
	const screen = await render(LateRows);
	document.querySelector<HTMLElement>('[data-add]')!.click();
	await expect.poll(() => document.querySelector('[data-entry-wait]')).not.toBeNull();

	await (screen.runtime.runtime as { whenAsyncBoundariesSettled: () => Promise<void> }).whenAsyncBoundariesSettled();
	const afterWait = shown();

	// The late code must have arrived before the route that delays it is taken down.
	await expect.poll(shown, { timeout: 5_000 }).toEqual(['value 1']);
	expect(afterWait).toEqual(['value 1']);
});
