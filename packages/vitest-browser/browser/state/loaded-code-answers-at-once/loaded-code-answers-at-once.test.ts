import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const text = (selector: string) => document.querySelector(selector)!.textContent;

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a press whose code is on the page changes the page and a row that stays in one task`, async () => {
		await open();
		const more = document.querySelector<HTMLElement>('[data-more]')!;
		more.click();
		await expect.poll(() => [text('output'), text('[data-row]')]).toEqual(['2', '2']);
		await new Promise((resolve) => setTimeout(resolve, 200));

		const rowWhenTheTaskEnded = new Promise((resolve) => {
			new MutationObserver((_, observer) => {
				if (text('output') !== '3') return;
				observer.disconnect();
				const { port1, port2 } = new MessageChannel();
				port1.onmessage = () => resolve(text('[data-row]'));
				port2.postMessage(0);
			}).observe(document.querySelector('main')!, { subtree: true, childList: true, characterData: true });
		});
		more.click();
		expect(await rowWhenTheTaskEnded).toBe('3');
	});
