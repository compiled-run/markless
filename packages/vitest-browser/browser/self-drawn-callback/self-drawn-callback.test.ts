import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Answers from './answers.tsui';
import Files from './files.tsui';
import Folded from './folded.tsui';
import Placed from './placed.tsui';
import Prefixed from './prefixed.tsui';
import Pressed from './pressed.tsui';
import Rooms from './rooms.tsui';

// A component that renders itself calls the callback its own level was given.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const) {
	const showFiles = () => (mode === 'served' ? renderSSR(Files) : render(Files));
	const showFolded = () => (mode === 'served' ? renderSSR(Folded) : render(Folded));

	test(`${mode}: every level's callback reaches the page`, async () => {
		const { container } = await showFiles();
		const items = () =>
			[...container.querySelectorAll('[data-item]')]
				.map((node) => node.textContent)
				.join(' ');
		const press = (id: string) =>
			container.querySelector<HTMLButtonElement>(`[data-item="${id}"]`)!.click();
		expect(items()).toBe('src lib deep readme');
		press('deep');
		await expect.poll(items).toBe('src lib deep* readme');
		press('lib');
		await expect.poll(items).toBe('src lib* deep* readme');
		press('src');
		await expect.poll(items).toBe('src* lib* deep* readme');
	});

	test(`${mode}: a callback that reads its row is given its own level's row`, async () => {
		const { container } = await showFiles();
		const path = () => container.querySelector('output')!.textContent;
		const press = (id: string) =>
			container.querySelector<HTMLButtonElement>(`[data-path="${id}"]`)!.click();
		press('deep');
		await expect.poll(path).toBe('src/lib/deep/');
		press('lib');
		await expect.poll(path).toBe('src/lib/');
		press('readme');
		await expect.poll(path).toBe('readme/');
	});

	test.for([
		['a callback that is the handler itself', 'direct', ['direct', 'direct', 'direct']],
		['a handler reads what its callback answers', 'asks', ['asks a', 'refused b', 'asks c']],
		[
			'a tree given no callback finds none at any level',
			'one none',
			['one none a', 'one none b', 'one none c'],
		],
		['a tree given a callback finds it at every level', 'one', ['one a', 'one b', 'one c']],
		[
			'a tree in rows of rows, given no callback, finds none at any level',
			'three none',
			['three none a', 'three none b', 'three none c'],
		],
		[
			'a tree in rows of rows, given a callback, finds it at every level',
			'three',
			['three a', 'three b', 'three c'],
		],
	] as const)(`${mode}: %s`, async ([, tree, said]) => {
		const { container } = await (mode === 'served' ? renderSSR(Answers) : render(Answers));
		const output = () => container.querySelector('output')!.textContent;
		for (const [index, id] of ['a', 'b', 'c'].entries()) {
			container
				.querySelector<HTMLButtonElement>(`[data-in="${tree}"] [data-press="${id}"]`)!
				.click();
			await expect.poll(output).toBe(said[index]);
			container.querySelector<HTMLButtonElement>('[data-clear]')!.click();
			await expect.poll(output).toBe('');
		}
	});

	test.for([
		['folded', 'x', 'one x'],
		['folded', 'a', 'list a'],
		['prefixed', 'x', 'one there x'],
		['prefixed', 'a', 'one here a'],
	] as const)(
		`${mode}: a tree from another file, in a placed component, calls back: %s %s`,
		async ([page, id, said]) => {
			const { container } = await (mode === 'served' ? renderSSR(Placed) : render(Placed));
			const box = container.querySelector(`[data-page="${page}"]`)!;
			box.querySelector<HTMLButtonElement>(`[data-pick="${id}"]`)!.click();
			await expect.poll(() => box.querySelector('output')!.textContent).toBe(said);
		},
	);

	test.for(['helper', 'declared', 'row'])(
		`${mode}: every level of a tree three files down calls back through a helper: %s`,
		async (tree) => {
			const { container } = await (mode === 'served' ? renderSSR(Rooms) : render(Rooms));
			for (const [room, prefix] of [
				['one', ''],
				['two', 'two: '],
				['three', 'three: '],
			])
				for (const item of ['p', 'q'])
					for (const id of ['a', 'b', 'c']) {
						container
							.querySelector<HTMLButtonElement>(
								`[data-room="${room} ${item}"] [data-tree="${tree}"] [data-press="${id}"]`,
							)!
							.click();
						await expect
							.poll(() => container.querySelector('output')!.textContent)
							.toBe(`${prefix}${room} ${item} ${item} ${id}`);
					}
		},
	);

	test(`${mode}: an ordinary component inside a level calls that level's callback`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Pressed) : render(Pressed));
		for (const id of ['c', 'a', 'd', 'b']) {
			container.querySelector<HTMLButtonElement>(`[data-press="${id}"]`)!.click();
			await expect.poll(() => container.querySelector('output')!.textContent).toBe(id);
		}
	});

	test(`${mode}: a callback handed to a tree reads the props of the component that wrote it`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Prefixed) : render(Prefixed));
		const button = (name: string) => container.querySelector<HTMLButtonElement>(name);
		const says = async (id: string, text: string) => {
			button(`[data-pick="${id}"]`)!.click();
			await expect.poll(() => container.querySelector('output')!.textContent).toBe(text);
		};
		await says('a', 'one here a');
		await says('x', 'one there x');
		for (const [id, kid] of [
			['a', 'b'],
			['x', 'y'],
		]) {
			button(`[data-open="${id}"]`)!.click();
			await expect.poll(() => button(`[data-pick="${kid}"]`)).not.toBeNull();
		}
		await says('b', 'one here b');
		await says('y', 'one there y');
	});

	test(`${mode}: a callback handed on as it is reaches the page from levels opened later`, async () => {
		const { container } = await showFolded();
		const picked = () => container.querySelector('output')!.textContent;
		const button = (name: string) => container.querySelector<HTMLButtonElement>(name);
		const open = async (id: string, kid: string) => {
			button(`[data-open="${id}"]`)!.click();
			await expect.poll(() => button(`[data-pick="${kid}"]`)).not.toBeNull();
		};
		await open('a', 'b');
		await open('b', 'c');
		button('[data-pick="c"]')!.click();
		await expect.poll(picked).toBe('list c');
		button('[data-pick="a"]')!.click();
		await expect.poll(picked).toBe('list a');
		await open('x', 'y');
		button('[data-pick="y"]')!.click();
		await expect.poll(picked).toBe('one y');
		button('[data-pick="quiet"]')!.click();
		button('[data-add]')!.click();
		await expect.poll(() => button('[data-open="new"]')).not.toBeNull();
		await open('new', 'newer');
		button('[data-pick="newer"]')!.click();
		await expect.poll(picked).toBe('list newer');
	});
}
