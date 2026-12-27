import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { cleanup, render } from '../../../src/index.ts';
import SlowPicker from './abr-slow.tsui';

// The code that wires a @try arrives after its @pending row shows, as on a first visit.
beforeAll(() => commands.serveLate('resume-async-wiring', 400));
afterAll(() => commands.serveLate('resume-async-wiring', 0));
afterEach(cleanup);

test('waiting for async content covers a @try whose code is still loading', async () => {
	const screen = await render(SlowPicker);
	document.querySelector<HTMLElement>('[data-pick]')!.click();
	await expect.poll(() => document.querySelector('[data-wait]')).not.toBeNull();

	await (screen.runtime.runtime as { whenAsyncBoundariesSettled: () => Promise<void> }).whenAsyncBoundariesSettled();

	expect([...document.querySelectorAll('[data-option]')].map((node) => node.textContent)).toEqual([
		'plain one',
		'plain two',
	]);
});
