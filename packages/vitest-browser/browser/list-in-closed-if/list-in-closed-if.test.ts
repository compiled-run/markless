import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Filtered from './filtered.tsui';
import Groups from './groups.tsui';
import Shapes from './shapes.tsui';

afterEach(() => cleanup());

const press = (id: string) => (document.getElementById(id) as HTMLElement).click();

// The first press of a kind loads its code, however long the server takes: wait for the page to change, not for a clock.
const until = (done: () => boolean) =>
	new Promise<void>((resolve) => {
		const look = () => {
			if (!done()) return;
			observer.disconnect();
			resolve();
		};
		const observer = new MutationObserver(look);
		observer.observe(document.body, { childList: true, characterData: true, subtree: true });
		look();
	});
const texts = (selector: string) =>
	[...document.querySelectorAll(selector)].map((element) => element.textContent!.replace(/\s+/g, ''));

type Entry = [id: number, name: string];

// What each block shows for the page's state, whatever was pressed to get there.
function wanted(items: ReadonlyArray<Entry>, open: boolean): Record<string, string> {
	const plain = items.map(([, name]) => name).join(''),
		counted = items.map(([, name]) => name + '0').join(''),
		shown = (text: string) => (open ? text : '');
	return {
		alone: shown(counted),
		between: 'h' + shown(counted) + 't',
		else: open ? counted : 'closed',
		'beside-elements': shown('h' + counted + 't'),
		'plain-rows': shown('h' + plain + 't'),
		'after-component': shown('own0' + plain),
		'before-component': shown(plain + 'own0'),
		'two-lists': shown(plain + counted),
		'after-if': shown((items.length > 2 ? 'many' : '') + plain),
		'empty-first': shown((counted || 'none') + 'own0'),
		'before-text': shown(plain + 'end'),
		'between-texts': shown('start' + plain + 'end'),
		'component-before-text': shown('own0' + plain + 'end'),
		'component-between-texts': shown('own0start' + plain + 'end'),
		'empty-between-texts': shown('start' + (plain || 'none') + 'end'),
		'empty-between': 'top' + shown('h' + (plain || 'none') + 't'),
	};
}

const changes: Record<string, (items: Entry[]) => Entry[]> = {
	open: (items) => items,
	rename: ([first, second, ...rest]) => [first!, [second![0], second![1] + 'Y'], ...rest],
	add: (items) => [...items, [10 + items.length, 'n' + items.length]],
	drop: (items) => items.slice(1),
	turn: (items) => [...items].reverse(),
	clear: () => [],
};

for (const how of ['served', 'drawn in the browser'] as const) {
	test(`a list in an @if shows its own rows once, in their place, through closing and opening (${how})`, async () => {
		if (how === 'served') await renderSSR(Shapes);
		else await render(Shapes);
		const pressed = new Set<string>();
		let items: Entry[] = [[1, 'x'], [2, 'y']],
			showing = true;
		const shows = () =>
			Object.fromEntries(Object.keys(wanted([], true)).map((id) => [id, texts('#' + id)[0]]));
		expect(shows()).toEqual(wanted(items, showing));
		for (const step of [
			'open', 'rename', 'add', 'open', 'rename', 'add', 'turn', 'drop', 'open', 'add', 'open',
			'clear', 'add', 'open', 'clear', 'open', 'add', 'add', 'clear', 'open', 'open', 'add',
		]) {
			press(step);
			items = changes[step]!(items);
			if (step === 'open') showing = !showing;
			if (!pressed.has(step)) await until(() => JSON.stringify(shows()) === JSON.stringify(wanted(items, showing)));
			pressed.add(step);
			await expect.poll(shows, { message: step }).toEqual(wanted(items, showing));
		}
	});

	test(`a list in a row's own @if follows its item while closed and answers presses once open (${how})`, async () => {
		if (how === 'served') await renderSSR(Groups);
		else await render(Groups);
		expect(texts('.item')).toEqual(['x*', 'y', 'z']);
		press('g1');
		await until(() => texts('.item').length === 1);
		expect(texts('.item')).toEqual(['z']);
		press('rename');
		press('g1');
		await until(() => texts('.item').length === 3);
		await expect.poll(() => texts('.item')).toEqual(['x*', 'Y', 'z']);
		(document.querySelectorAll('.item')[1] as HTMLElement).click();
		await expect.poll(() => texts('.item')).toEqual(['x', 'Y*', 'z']);
	});

	test(`rows of a filtered list answer presses after their @if opens again (${how})`, async () => {
		if (how === 'served') await renderSSR(Filtered);
		else await render(Filtered);
		press('open');
		await until(() => texts('#rows i').length === 0);
		press('open');
		press('add');
		await until(() => texts('#rows i').length === 2);
		await expect.poll(() => texts('#rows i')).toEqual(['y0', 'n0']);
		for (const row of document.querySelectorAll<HTMLElement>('#rows i')) row.click();
		await expect.poll(() => texts('#rows i')).toEqual(['y1', 'n1']);
	});
}
