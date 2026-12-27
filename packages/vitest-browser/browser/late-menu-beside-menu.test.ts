import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import BothPage from './late-menu-beside-menu/both-page.tsui';
import Page from './late-menu-beside-menu/page.tsui';
import PanelPage from './late-menu-beside-menu/panel-page.tsui';
import ServedPanel from './late-menu-beside-menu/served-panel.tsui';
import TwoIfsRow from './late-menu-beside-menu/two-ifs-row.tsui';
import TwoIfs from './late-menu-beside-menu/two-ifs.tsui';

afterEach(() => cleanup());

const press = (root: ParentNode, name: string) => [...root.querySelectorAll<HTMLElement>('button, [role=menuitemradio]')].find((each) => each.textContent === name)!.click();
const items = (root: ParentNode) => root.querySelectorAll('[role=menuitemradio]').length;
const ticked = (root: ParentNode) => [...root.querySelectorAll('[role=menuitemradio][aria-checked=true]')].map((each) => each.textContent);

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: in a row, a menu that an @if draws later works beside one that is already there`, async () => {
		const { container } = await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		press(container, 'Open');
		await expect.poll(() => items(container)).toBe(2);
		press(container, 'More');
		await expect.poll(() => items(container)).toBe(4);
		expect(ticked(container)).toEqual(['Red', 'Small']);
		press(container, 'Colour');
		press(container, 'Blue');
		await expect.poll(() => ticked(container)).toEqual(['Blue', 'Small']);
	});

	test(`${mode}: the page's own menu, drawn later too, stays apart from the row's`, async () => {
		const { container } = await (mode === 'CSR' ? render(BothPage) : renderSSR(BothPage));
		press(container, 'Open');
		await expect.poll(() => items(container)).toBe(2);
		press(container, 'More');
		await expect.poll(() => items(container)).toBe(4);
		expect(ticked(container)).toEqual(['Red', 'Small']);
		press(container, 'Own');
		await expect.poll(() => items(container)).toBe(6);
		expect(ticked(container)).toEqual(['Red', 'Red', 'Small']);
		press(container.querySelector('section')!, 'Colour');
		press(container.querySelector('section')!, 'Blue');
		await expect.poll(() => ticked(container)).toEqual(['Red', 'Blue', 'Small']);
	});

	test(`${mode}: one write that draws a menu and another @if beside it draws both`, async () => {
		const { container } = await (mode === 'CSR' ? render(TwoIfs) : renderSSR(TwoIfs));
		press(container, 'More');
		await expect.poll(() => container.querySelectorAll('i').length).toBe(1);
		await expect.poll(() => ticked(container)).toEqual(['Red']);
	});

	test(`${mode}: the same in a row`, async () => {
		const { container } = await (mode === 'CSR' ? render(TwoIfsRow) : renderSSR(TwoIfsRow));
		press(container, 'Open');
		await expect.poll(() => container.querySelectorAll('section').length).toBe(2);
		press(container, 'More');
		await expect.poll(() => container.querySelectorAll('i').length).toBe(1);
		await expect.poll(() => ticked(container)).toEqual(['Red']);
	});

	test(`${mode}: the same in a panel an @if drew, beside a menu of its own`, async () => {
		const { container } = await (mode === 'CSR' ? render(PanelPage) : renderSSR(PanelPage));
		press(container, 'Open');
		await expect.poll(() => items(container)).toBe(2);
		press(container, 'More');
		await expect.poll(() => container.querySelectorAll('i').length).toBe(1);
		await expect.poll(() => ticked(container)).toEqual(['Small', 'Red']);
	});

	test(`${mode}: the same when the panel is there from the start`, async () => {
		const { container } = await (mode === 'CSR' ? render(ServedPanel) : renderSSR(ServedPanel));
		press(container, 'More');
		await expect.poll(() => container.querySelectorAll('i').length).toBe(1);
		await expect.poll(() => ticked(container)).toEqual(['Small', 'Red']);
	});
}
