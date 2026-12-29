import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

// The page is not the first component in its file that places others, so its parts are not numbered from nought.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const)
	test(`${mode}: each copy of a component reads the element it wrote`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const copy = (name: string) => container.querySelector<HTMLElement>(`[data-copy="${name}"]`)!;
		const press = (name: string) => copy(name).querySelector('button')!.click();
		for (const name of ['k', 'l']) press(name);
		await expect.poll(() => container.querySelectorAll('[data-copy="k"] b, [data-copy="l"] b').length).toBe(2);
		const names = 'abcdefghijkl'.split('');
		for (const name of names) press(name);
		await expect
			.poll(() => names.map((name) => copy(name).querySelector('output')!.textContent))
			.toEqual(names.map((name) => `${name}1`));
		for (const name of ['m', 'n']) {
			press(name);
			await expect.poll(() => container.querySelector('[data-told]')!.textContent).toBe(`${name} ${name}1`);
		}
	});
