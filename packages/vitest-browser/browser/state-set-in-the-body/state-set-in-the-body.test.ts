import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Awaited from './awaited.tsui';
import Linked from './linked.tsui';
import Plain from './page.tsui';
import Shapes from './shapes.tsui';

afterEach(() => cleanup());

const shown = (within: Element) =>
	Object.fromEntries(
		[...within.querySelectorAll('b, i, ul')].map((element) => [
			element.getAttributeNames().find((name) => name.startsWith('data-')) ?? element.localName,
			element.textContent,
		]),
	);
const press = (within: Element, name: string) =>
	within.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();

describe.each([
	['served', { plain: () => renderSSR(Plain), shapes: () => renderSSR(Shapes), linked: () => renderSSR(Linked) }],
	['drawn in the browser', { plain: () => render(Plain), shapes: () => render(Shapes), linked: () => render(Linked) }],
])('state the component body sets, on a page %s', (_, page) => {
	test('a new value shows in text, in an attribute and in a child, and a press counts on from it', async () => {
		const { container } = await page.plain();
		expect(shown(container)).toEqual({ 'data-text': '5', 'data-prop': '5', 'data-before': '0', 'data-after': '5' });
		expect(container.querySelector('button')!.title).toBe('n5');
		press(container, 'add');
		await expect.poll(() => shown(container)).toEqual({ 'data-text': '6', 'data-prop': '6', 'data-before': '0', 'data-after': '5' });
	});

	test('a loop, a changed field, a filled list and a new list all show', async () => {
		const { container } = await page.shapes();
		const before = { 'data-last': '39', 'data-double': '78', 'data-user': 'bob:1', 'data-if': 'big', ul: '12' };
		expect(shown(container)).toEqual(before);
		press(container, 'add');
		await expect
			.poll(() => shown(container))
			.toEqual({ ...before, 'data-last': '40', 'data-double': '80', ul: '123' });
	});

	test('props, a body function and a state copied before the change are worked out in their order', async () => {
		const { container } = await page.linked();
		const card = container.querySelector('section')!;
		expect(shown(card)).toMatchObject({
			'data-first': '9',
			'data-copy': '8',
			'data-total': '6:12',
			'data-label': 'big',
			'data-late': 'renamed',
		});
		press(card, 'add');
		await expect.poll(() => shown(card)).toMatchObject({ 'data-first': '10', 'data-copy': '8', 'data-total': '7:14' });
		press(container, 'open');
		await expect.poll(() => container.querySelectorAll('section').length).toBe(2);
		expect(shown(container.querySelectorAll('section')[1]!)).toMatchObject({
			'data-first': '21',
			'data-copy': '20',
			'data-total': '6:12',
			'data-label': 'small',
		});
	});
});

test('a served page sends the browser what the body set after an await', async () => {
	const { container } = await renderSSR(Awaited);
	expect(shown(container)).toEqual({ 'data-count': '2', 'data-next': '3', ul: 'annbob' });
	press(container, 'add');
	await expect.poll(() => shown(container)).toEqual({ 'data-count': '3', 'data-next': '4', ul: 'annbobeve' });
});
