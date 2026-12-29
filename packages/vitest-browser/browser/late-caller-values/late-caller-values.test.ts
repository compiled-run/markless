import { cleanup, render, renderSSR } from '../../src/index.ts';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

afterEach(() => cleanup());

const NAMES = ["nested-host", "nested-part", "nested-expr", "nested-partrest", "deep-host", "deep-part", "deep-expr", "deep-partrest", "switched-host", "switched-part", "switched-expr", "switched-partrest", "row-host", "row-part", "row-expr", "row-partrest", "rowif-host", "rowif-part", "rowif-expr", "rowif-partrest", "listin-host", "listin-part", "listin-expr", "listin-hostrest", "listin-partrest", "tried-host", "tried-part", "tried-expr", "tried-hostrest", "tried-partrest", "inpart-host", "inpart-part", "inpart-expr", "inpart-partrest"];
const all = (selector: string) => document.querySelectorAll<HTMLElement>(selector).forEach((button) => button.click());
const seen = () =>
	Object.fromEntries(
		NAMES.map((name) => [name, [...document.querySelectorAll(`[data-near="${name}"]`)].map((node) => `${node.textContent} ${node.getAttribute('title')}`).join()]),
	);
const want = (text: string) => Object.fromEntries(NAMES.map((name) => [name, text]));

for (const mode of ['CSR', 'SSR'])
	for (const change of ['after', 'before', 'between'])
		test(`${mode}: what is drawn later shows its caller's state, changed ${change}`, async () => {
			await (mode === 'CSR' ? render(Page) : renderSSR(Page));
			const pause = () => new Promise((settled) => setTimeout(settled, 300));
			if (change === 'before') all('[data-change]');
			for (const step of [1, 2, 3]) {
				all(`[data-step${step}]`);
				await pause();
				if (step === 1 && change === 'between') all('[data-change]');
			}
			if (change === 'after') {
				await expect.poll(seen).toEqual(want('Name Hint'));
				all('[data-change]');
			}
			await expect.poll(seen).toEqual(want('Other Tip'));
		});

for (const mode of ['CSR', 'SSR'])
	test(`${mode}: a function the caller hands to content drawn later is called once per press`, async () => {
		await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		all('[data-step1]');
		await expect.poll(() => document.querySelectorAll('[data-call]').length).toBe(1);
		all('[data-step2]');
		await expect.poll(() => document.querySelectorAll('[data-call]').length).toBe(2);
		all('[data-call]');
		await expect.poll(() => document.querySelector('output')!.textContent).toBe('2');
	});
