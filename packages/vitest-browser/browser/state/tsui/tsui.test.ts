import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Counter from './counter.tsui';

afterEach(() => cleanup());

test.each([
	['rendered in the browser', () => render(Counter)],
	['served as HTML', () => renderSSR(Counter)],
])('a .tsui component %s takes a press', async (_name, show) => {
	const { container } = await show();
	const button = container.querySelector('button')!;
	expect(button.textContent).toBe('Pressed 0');
	button.click();
	await expect.poll(() => button.textContent).toBe('Pressed 1');
});
