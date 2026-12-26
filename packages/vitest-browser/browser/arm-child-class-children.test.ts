import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import { FramedToggle } from './arm-child-class-children/page.tsui';

// Children placed after a component whose @if arms hold a child with a conditional class keep their attribute writes.
afterEach(() => cleanup());

const WAIT = { timeout: 3_000, interval: 10 };

test.each([
	['CSR', () => render(FramedToggle)],
	['SSR', () => renderSSR(FramedToggle)],
] as const)('a toggle passed as children shows its panel (%s)', async (_mode, mount) => {
	const container = (await mount()).container as HTMLElement;
	const panel = () => container.querySelector<HTMLElement>('[data-panel]')!;
	expect(panel().hidden).toBe(true);
	container.querySelector<HTMLElement>('[data-toggle]')!.click();
	await expect.poll(() => panel().hidden, WAIT).toBe(false);
	container.querySelector<HTMLElement>('[data-toggle]')!.click();
	await expect.poll(() => panel().hidden, WAIT).toBe(true);
});
