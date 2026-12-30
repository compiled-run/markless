import { expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import ForgePage from './forge-page.tsui';

const modes = [
	['server-rendered', async () => (await renderSSR(ForgePage)).container],
	['client-rendered', async () => (await render(ForgePage)).container as unknown as HTMLElement],
] as const;
const text = (page: HTMLElement, name: string) => page.querySelector(`[data-${name}]`)?.textContent;
const press = (page: HTMLElement, name: string) => page.querySelector<HTMLElement>(`[data-${name}]`)!.click();

test.each(modes)('a shared() method called from other files reads the constant lists of its own file (%s)', async (_mode, mount) => {
	const page = await mount();
	press(page, 'first');
	await expect.poll(() => text(page, 'metal')).toBe('iron');
	press(page, 'second');
	await expect.poll(() => text(page, 'metal')).toBe('gold');
	press(page, 'grip');
	await expect.poll(() => text(page, 'part')).toBe('grip');
	press(page, 'take="1"');
	await expect.poll(() => text(page, 'part')).toBe('blade');
	press(page, 'restock');
	await expect.poll(() => text(page, 'parts')).toBe('iron,gold,tin');
});

test.each([
	['server-rendered', () => renderSSR(ForgePage)],
	['client-rendered', () => render(ForgePage)],
] as const)('a list of the file used as a start value is each page’s own copy (%s)', async (_mode, mount) => {
	const first = await mount();
	const one = first.container as HTMLElement;
	press(one, 'add');
	await expect.poll(() => text(one, 'stock')).toBe('iron,gold,tin,lead');
	press(one, 'restock');
	await expect.poll(() => text(one, 'parts')).toBe('iron,gold,tin');
	await cleanup();

	const two = (await mount()).container as HTMLElement;
	expect(text(two, 'stock')).toBe('iron,gold,tin');
	press(two, 'add');
	await expect.poll(() => text(two, 'stock')).toBe('iron,gold,tin,lead');
});

test.each([
	['server-rendered', () => renderSSR(ForgePage)],
	['client-rendered', () => render(ForgePage)],
] as const)('a copy of the constant put in state can change without changing the constant (%s)', async (_mode, mount) => {
	const shows = async (page: HTMLElement, parts: string, current: string, items: string) => {
		await expect.poll(() => [text(page, 'parts'), text(page, 'current'), text(page, 'items')]).toEqual([parts, current, items]);
	};
	const fill = async (page: HTMLElement) => {
		press(page, 'restock');
		press(page, 'pick');
		press(page, 'collect');
		await shows(page, 'iron,gold,tin', 'blade', 'blade,grip');
	};
	for (let visit = 0; visit < 2; visit++) {
		const page = (await mount()).container as HTMLElement;
		await fill(page);
		press(page, 'change');
		await shows(page, 'iron,gold,tin,lead', 'blade!', 'blade!,grip');
		await fill(page);
		press(page, 'write');
		await shows(page, 'iron,gold,tin,zinc', 'other', 'blade,grip');
		await fill(page);
		await cleanup();
	}
});
