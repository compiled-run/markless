import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './new-row-hides-list/page.tsui';

afterEach(cleanup);

async function opens(container: HTMLElement) {
	const text = (selector: string) => [...container.querySelectorAll(selector)].map((each) => each.textContent).join();
	const press = async (button: string, shows: string, said: string) => {
		container.querySelector<HTMLElement>(button)!.click();
		await expect.poll(() => text(shows)).toBe(said);
	};
	await press('.next', 'h2', 'pear');
	await press('.sizes', '.size', 'small,large');
	await press('.colours', '.colour', 'colour 0');
	await press('.colours', '.colour', 'colour 0,colour 1');
	await press('.notes', '.note', 'wrapped');
	await press('.colours', '.colour', 'colour 0,colour 1,colour 2');
}

// Each list sits in an @if that is still closed when the row is built, inside another component's tags.
test('CSR: a new row draws the lists its closed @ifs hold when they open', async () => {
	await opens((await render(Page)).container);
});

test('SSR: a new row draws the lists its closed @ifs hold when they open', async () => {
	await opens((await renderSSR(Page)).container);
});
