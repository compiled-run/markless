import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './arm-handler-other-file/page.tsui';

afterEach(() => cleanup());

const all = (name: string) => [...document.querySelectorAll<HTMLElement>(`[data-${name}]`)];
const picked = () => all('picked').map((shown) => shown.textContent);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a button in an @if of a component that its own file uses too acts on the page it stands on`, async () => {
		await open();
		for (const [at, now] of [
			[0, ['none, mine', 'none']],
			[1, ['none, mine', 'none, other']],
		] as const) {
			all('open')[at]!.click();
			await expect.poll(() => all('pick').length).toBe(1);
			all('pick')[0]!.click();
			await expect.poll(picked).toEqual(now);
			await expect.poll(() => all('pick').length).toBe(0);
		}
	});
