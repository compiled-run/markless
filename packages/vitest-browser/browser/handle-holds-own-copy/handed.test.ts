import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './handed.tsui';

// Whoever reads a handle gets the elements of the component that made it; a shared() handle keeps its own reach.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const)
	test(`${mode}: a handle read by another component holds its maker's elements`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const names = 'abcdefghijklmno'.split('');
		const copy = (name: string) => container.querySelector<HTMLElement>(`[data-copy="${name}"]`)!;
		for (const name of names) copy(name).querySelector<HTMLElement>('[data-read]')!.click();
		await expect
			.poll(() => names.map((name) => copy(name).querySelector('output')!.textContent))
			.toEqual(names.map((name) => `${name}1,${name}2`));
	});
