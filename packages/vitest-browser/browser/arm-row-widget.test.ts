import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './arm-row-widget/page.tsui';

afterEach(() => cleanup());

const press = (root: ParentNode, name: string) => [...root.querySelectorAll('button')].find((each) => each.textContent === name)!.click();

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: a family drawn late inside a list row keeps its root's state for the items of its own list`, async () => {
		const { container } = await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		press(container, 'Load');
		await expect.poll(() => container.querySelectorAll('[aria-pressed]').length).toBe(2);
		press(container, 'two');
		await expect.poll(() => container.querySelector('[aria-pressed=true]')?.textContent).toBe('two');
	});
