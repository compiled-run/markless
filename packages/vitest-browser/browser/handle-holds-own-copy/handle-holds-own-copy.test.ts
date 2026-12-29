import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

// A handle made in a component holds that copy's elements, and those of the parts it was handed to.
afterEach(() => cleanup());

const COPIES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'kin', 'kfar'];

for (const mode of ['served', 'drawn in the browser'] as const)
	test(`${mode}: each copy of a component holds its own elements`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const copy = (name: string) => container.querySelector<HTMLElement>(`[data-copy="${name}"]`)!;
		const press = (name: string, button: string) => copy(name).querySelector<HTMLElement>(`[data-${button}]`)!.click();
		const holds = async (names: ReadonlyArray<string>) => {
			for (const name of names) press(name, 'read');
			await expect
				.poll(() => names.map((name) => copy(name).querySelector('output')!.textContent))
				.toEqual(names.map((name) => `${name}1,${name}2`));
		};
		await holds(COPIES);
		press('c', 'add');
		press('e', 'flip');
		await expect.poll(() => copy('c').querySelectorAll('li').length).toBe(3);
		press('c', 'read');
		press('e', 'read');
		await expect.poll(() => copy('c').querySelector('output')!.textContent).toBe('c1,c2,c3');
		await expect.poll(() => copy('e').querySelector('output')!.textContent).toBe('');
		press('e', 'flip');
		await expect.poll(() => copy('e').querySelectorAll('li').length).toBe(2);
		await holds(['d', 'e', 'f']);

		press('k', 'outer');
		await expect.poll(() => copy('k').querySelector('[data-outer-said]')!.textContent).toBe('k1');
		container.querySelector<HTMLElement>('[data-page]')!.click();
		await expect.poll(() => container.querySelector('[data-page-said]')!.textContent).toBe('page1');
	});
