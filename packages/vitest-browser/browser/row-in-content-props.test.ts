import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './row-in-content-props/page.tsui';

afterEach(cleanup);

async function picks(container: HTMLElement) {
	const row = (at: number) => container.querySelectorAll('li')[at]!;
	const pick = async (at: number, said: string) => {
		row(at).querySelector<HTMLElement>('p button')!.click();
		await expect.poll(() => row(at).querySelector('output')!.textContent).toBe(said);
	};
	await pick(0, 'fig 3 each');
	await pick(1, 'pear 4 each');
	row(1).querySelector<HTMLElement>('.more')!.click();
	await expect.poll(() => row(1).querySelector('p button')!.textContent).toBe('5 each');
	await pick(1, 'pear 5 each');
	await pick(0, 'fig 3 each');
	container.querySelector<HTMLElement>('.add')!.click();
	await expect.poll(() => container.querySelectorAll('li').length).toBe(3);
	await pick(2, 'banana 6 each');
}

// The list is written inside another component's tags, so a row's path on the page is not the one its elements spell.
test('CSR: a press in a row reads the value its row component worked out', async () => {
	await picks((await render(Page)).container);
});

test('SSR: a press in a row reads the value its row component worked out', async () => {
	await picks((await renderSSR(Page)).container);
});
