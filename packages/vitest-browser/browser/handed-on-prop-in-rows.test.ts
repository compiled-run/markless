import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './handed-on-prop-in-rows/page.tsui';

// The shapes of handed-on-prop, each in a list row: directly, through a component, and in a list of that component's own.

vi.setConfig({ testTimeout: 60_000, expect: { poll: { timeout: 10_000 } } } as Parameters<typeof vi.setConfig>[0]);

afterEach(() => cleanup());

const BOOKS: Record<string, string> = { a: 'red of 1', b: 'blue of 2', c: 'new of 1', d: 'last of 2' };

type Pick = { readonly button: string; readonly shown: string; readonly text: string };

function picksOf(shape: string, id: string): Pick[] {
	const name = `${shape}-${id}`;
	const itself = (button: string) => ({ button, shown: button, text: `${button} ${BOOKS[id]}` });
	if (shape === 'floor') return [itself(`${name}-one`), itself(`${name}-two`)];
	if (shape === 'shelves')
		return ['left', 'right'].map((end) => ({
			button: `${name}-${end}`,
			shown: name,
			text: `${name}-${end}: ${name}-${end} ${BOOKS[id]}`,
		}));
	return [itself(name)];
}

async function everyRowPicksItsOwn(container: HTMLElement, shape: string) {
	const shown = () =>
		Object.fromEntries(
			[...container.querySelectorAll<HTMLElement>('[data-picked]')].map((output) => [output.dataset.picked!, output.textContent]),
		);
	const press = async (pick: Pick) => {
		const button = () => container.querySelector<HTMLElement>(`[data-pick="${pick.button}"]`);
		await expect.poll(button, { message: pick.button }).toBeTruthy();
		const expected = { ...shown(), [pick.shown]: pick.text };
		button()!.click();
		await expect.poll(shown, { message: pick.button }).toEqual(expected);
	};
	for (const id of ['a', 'b']) for (const pick of picksOf(shape, id)) await press(pick);
	container.querySelector<HTMLElement>('[data-add]')!.click();
	for (const id of ['c', 'd', 'a']) for (const pick of picksOf(shape, id)) await press(pick);
}

describe.each(['plain', 'wing', 'floor', 'shelves'])('rows of the shape %s, and rows added later,', (shape) => {
	test('CSR: each call the callback of their own row', async () => {
		await everyRowPicksItsOwn((await render(Page)).container as HTMLElement, shape);
	});
	test('SSR resume: each call the callback of their own row', async () => {
		await everyRowPicksItsOwn((await renderSSR(Page)).container as HTMLElement, shape);
	});
});
