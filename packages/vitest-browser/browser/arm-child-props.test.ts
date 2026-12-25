import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import OpenPage from './arm-child-props/open-page.tsrx';
import Page from './arm-child-props/page.tsrx';

afterEach(() => cleanup());

const press = (root: ParentNode, name: string) =>
	[...root.querySelectorAll('button')].find((button) => button.textContent === name)!.click();

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: a component in an @else of a shown component reads its props when one of them changes`, async () => {
		const { container } = await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		press(container, 'Panel');
		await expect.poll(() => container.querySelector('p')?.textContent).toBe('Nothing open');
		press(container, 'Files');
		await expect.poll(() => container.querySelector('p')).toBeNull();
		press(container, 'One');
		await expect.poll(() => container.querySelector('nav')?.textContent?.trim()).toBe('srcdeepsrc/deep/one.ts');
		await expect.poll(() => container.querySelector('output')?.textContent).toBe('https://example.test/src/deep/one.ts');
	});

test('SSR: attach on a list row runs in a component two served @if blocks deep', async () => {
	const { container } = await renderSSR(OpenPage);
	await expect.poll(() => container.querySelector('output')?.textContent).toBe('https://example.test/src/one.ts');
	press(container, 'One');
	await expect.poll(() => container.querySelector('output')?.textContent).toBe('https://example.test/src/deep/one.ts');
});
