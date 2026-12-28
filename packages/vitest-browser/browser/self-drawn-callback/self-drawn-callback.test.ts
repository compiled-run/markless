import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Files from './files.tsui';
import Folded from './folded.tsui';
import Prefixed from './prefixed.tsui';
import Pressed from './pressed.tsui';

// A component that renders itself calls the callback its own level was given.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const) {
	const showFiles = () => (mode === 'served' ? renderSSR(Files) : render(Files));
	const showFolded = () => (mode === 'served' ? renderSSR(Folded) : render(Folded));

	test(`${mode}: every level's callback reaches the page`, async () => {
		const { container } = await showFiles();
		const items = () => [...container.querySelectorAll('[data-item]')].map((node) => node.textContent).join(' ');
		const press = (id: string) => container.querySelector<HTMLButtonElement>(`[data-item="${id}"]`)!.click();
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
		const press = (id: string) => container.querySelector<HTMLButtonElement>(`[data-path="${id}"]`)!.click();
		press('deep');
		await expect.poll(path).toBe('src/lib/deep/');
		press('lib');
		await expect.poll(path).toBe('src/lib/');
		press('readme');
		await expect.poll(path).toBe('readme/');
	});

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
		for (const [id, kid] of [['a', 'b'], ['x', 'y']]) {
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
