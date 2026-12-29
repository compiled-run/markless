import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import PlainPage from './menu-pick-focus/plain.tsui';
import ArmPage from './menu-pick-focus/arm.tsui';
import RowPage from './menu-pick-focus/row.tsui';
import RowArmPage from './menu-pick-focus/rowarm.tsui';
import FlatsPage from './menu-pick-focus/flats.tsui';
import TwoPage from './menu-pick-focus/two.tsui';

// The handler of a menu reads an element() handle of the component it was written in, whichever item called it.
afterEach(() => cleanup());

const pages = [
	['plain CSR', () => render(PlainPage)], ['plain SSR', () => renderSSR(PlainPage)],
	['arm CSR', () => render(ArmPage)], ['arm SSR', () => renderSSR(ArmPage)],
	['row CSR', () => render(RowPage)], ['row SSR', () => renderSSR(RowPage)],
	['rowarm CSR', () => render(RowArmPage)], ['rowarm SSR', () => renderSSR(RowArmPage)],
	['flats CSR', () => render(FlatsPage)], ['flats SSR', () => renderSSR(FlatsPage)],
	['two CSR', () => render(TwoPage)], ['two SSR', () => renderSSR(TwoPage)],
] as const;
for (const [name, draw] of pages)
	for (const value of ['all', 'high'])
		test(`${name}: ${value}`, async () => {
			const { container } = await draw();
			container.querySelector<HTMLElement>('[data-fill]')!.click();
			const items = () => [...container.querySelectorAll<HTMLElement>('[role=menuitemradio]')].filter((x) => x.textContent === value);
			await expect.poll(() => items().length).toBeGreaterThan(0);
			await expect.poll(() => container.querySelectorAll('[role=menuitemradio]').length % 3).toBe(0);
			const open = container.querySelector<HTMLElement>('[data-open]')!;
			open.click();
			await expect.poll(() => open.getAttribute('aria-expanded')).toBe('true');
			items()[0]!.click();
			await expect.poll(() => open.textContent).toBe(value);
			await expect.poll(() => document.activeElement).toBe(open);
		});
