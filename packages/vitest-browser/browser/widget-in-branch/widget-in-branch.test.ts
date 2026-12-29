import { cleanup, render, renderSSR } from '../../src/index.ts';
import { afterEach, expect, test } from 'vitest';
import Insets from './insets.tsui';
import Near from './near.tsui';
import OwnIdRows from './own-id-rows.tsui';
import OwnIds from './own-ids.tsui';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => {
	for (const button of document.querySelectorAll<HTMLElement>(selector)) button.click();
};
const own = (root: Element, selector: string) =>
	[...root.querySelectorAll(selector)].filter((part) => part.closest('[data-root]') === root);
/** Each widget: its name, whether its label and its input are its own, and whether its input is described by its help. */
const seen = () =>
	[...document.querySelectorAll('[data-root]')].map((root) => {
		const name = root.getAttribute('data-root'),
			input = own(root, 'input')[0],
			help = own(root, '[data-help]')[0];
		return [
			name,
			(own(root, 'label')[0] as HTMLLabelElement).control === input && input?.getAttribute('data-of') === name,
			help
				? help.getAttribute('data-help') === name && help.id !== '' && input?.getAttribute('aria-describedby') === help.id
				: null,
		];
	});
const NAMES = ['one-a', 'first-a', 'second-a', 'first-b', 'second-b', 'own', 'swapped'];

for (const mode of ['CSR', 'SSR']) {
	test(`${mode}: a part in a block that opens finds the widget it stands in`, async () => {
		await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		const want = (open: boolean) => NAMES.map((name) => [name, true, open && name !== 'swapped' ? true : null]);
		expect(seen()).toEqual(want(false));
		for (const open of [true, false, true]) {
			press('[data-turn],[data-open]');
			await expect.poll(seen).toEqual(want(open));
			await expect.poll(() => document.querySelectorAll('[data-case=swapped] p').length).toBe(open ? 1 : 0);
		}
	});

	test(`${mode}: so does one further in, in a widget inside a widget, and in a row added later`, async () => {
		await (mode === 'CSR' ? render(Near) : renderSSR(Near));
		const want = (open: boolean) => [
			...['boxed', 'deep', 'switched', 'outer'].map((name) => [name, true, open || null]),
			...(open ? [['inner', true, true]] : []),
			...['grown', 'single'].map((name) => [name, true, open || null]),
		];
		expect(seen()).toEqual(want(false));
		press('[data-turn],[data-open],[data-add]');
		await expect.poll(seen).toEqual(want(true));
	});

	test(`${mode}: and what names it writes the id its author gave it`, async () => {
		await (mode === 'CSR' ? render(OwnIds) : renderSSR(OwnIds));
		const ids = () =>
			[...document.querySelectorAll('[data-root]')].map((root) => [
				root.querySelector('input')?.id,
				root.querySelector('label')?.htmlFor,
				root.querySelector('[data-help]')?.id === root.querySelector('input')?.getAttribute('aria-describedby'),
			]);
		press('[data-turn]');
		await expect.poll(ids).toEqual(
			['in-a', 'late-a', 'in-b', 'late-b', 'plain'].map((id) => [id, id, true]),
		);
		expect([...document.querySelectorAll('[data-help]')].map(({ id }) => id).filter((id) => !id.startsWith('mx-'))).toEqual([
			'help-a',
			'help-b',
			'plain-help',
		]);
	});

	test(`${mode}: also from a list row, when the element that has the id stands beside the list`, async () => {
		await (mode === 'CSR' ? render(OwnIdRows) : renderSSR(OwnIdRows));
		const named = () =>
			['single', 'several', 'listed'].map((name) =>
				[...document.querySelectorAll<HTMLLabelElement>(`[data-root=${name}] label`)].map((label) => label.htmlFor),
			);
		const want = (single: number, listed: number) => [
			Array(single).fill('single-in'),
			Array(single * 2).fill('several-in'),
			Array(listed).fill('listed-in'),
		];
		expect(named()).toEqual(want(1, 0));
		press('[data-turn]');
		await expect.poll(named).toEqual(want(2, 2));
		press('[data-turn]');
		await expect.poll(named).toEqual(want(3, 1));
	});

	test(`${mode}: a component that starts a widget finds its own and the one around it`, async () => {
		await (mode === 'CSR' ? render(Insets) : renderSSR(Insets));
		const want = (open: boolean) => ['around', 'inset', 'second', 'second-inset'].map((name) => [name, true, open || null]);
		const labels = () =>
			[...document.querySelectorAll<HTMLLabelElement>('[data-row] label')].map((label) => label.control?.getAttribute('data-of') ?? null);
		expect(seen()).toEqual(want(false));
		for (const open of [true, false, true]) {
			press('[data-turn]');
			await expect.poll(seen).toEqual(want(open));
			await expect.poll(labels).toEqual(open ? ['around', 'second'] : []);
		}
	});
}
