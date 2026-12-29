import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import BoundBelow from './bound-below.tsui';
import SameName from './same-name.tsui';

afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const) {
	test(`${mode}: a handle holds what other components bind for it, and only its own copy's`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(BoundBelow) : render(BoundBelow));
		for (const button of container.querySelectorAll<HTMLElement>('button')) button.click();
		await expect
			.poll(() => [...container.querySelectorAll('output')].map((output) => output.textContent))
			.toEqual(['1s34567', '1s34567', '2', '2']);
	});

	test(`${mode}: a component of another file may use the same name`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(SameName) : render(SameName));
		container.querySelector<HTMLElement>('[data-p]')!.click();
		await expect.poll(() => container.querySelector('[data-o]')!.textContent).toBe('p1');
	});
}
