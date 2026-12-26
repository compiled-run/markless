import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import ListPage from './row-moves-while-drawn/list.tsrx';

afterEach(() => cleanup());

for (const mode of ['CSR', 'SSR'] as const)
	for (const turns of [0, 1, 40])
		test(`${mode}: a new row whose item changes ${turns} turns later shows the newer item`, async () => {
			const props = { turns };
			const { container } = await (mode === 'CSR' ? render(ListPage, { props }) : renderSSR(ListPage, { props }));
			const press = (name: string) => container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();
			const rows = () => [...container.querySelectorAll('[data-step]')].map((row) => row.textContent?.trim());
			press('start');
			await expect.poll(rows).toEqual(['Step two']);
			press('add');
			await expect.poll(rows).toEqual(['Step two', 'Step three']);
		});

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: a new row whose item changes long after it was drawn, in the same handler, shows the newer item`, async () => {
		const props = { pause: 300 };
		const { container } = await (mode === 'CSR' ? render(ListPage, { props }) : renderSSR(ListPage, { props }));
		container.querySelector<HTMLButtonElement>('[data-start]')!.click();
		await expect.poll(() => [...container.querySelectorAll('[data-step]')].map((row) => row.textContent?.trim())).toEqual(['Step two']);
	});
