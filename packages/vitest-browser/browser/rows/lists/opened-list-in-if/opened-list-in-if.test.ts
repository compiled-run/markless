import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import Page from './page.tsui';
import TryPage from './try-page.tsui';

// A component that a press puts into the page keeps the rows of a list inside its own @if up to date.
afterEach(() => cleanup());

const press = (container: ParentNode, name: string) => container.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const texts = (container: ParentNode, selector: string) => [...container.querySelectorAll(selector)].map((found) => found.textContent!.trim());

async function expectRowsToFollow(container: ParentNode, selector = 'li:not([data-group])') {
	const rows = () => texts(container, selector);
	await expect.poll(() => container.querySelector('[data-open]')).not.toBeNull();
	for (let time = 0; time < 2; time++) {
		press(container, 'open');
		await expect.poll(rows).toEqual(['koala', 'wombat']);
		press(container, 'drop');
		await expect.poll(rows).toEqual(['wombat']);
		press(container, 'back');
		await expect.poll(rows).toEqual(['koala', 'wombat']);
		press(container, 'open');
		await expect.poll(rows).toEqual([]);
	}
}

async function expectGroupsToFollow(container: ParentNode) {
	const words = () => [...container.querySelectorAll('[data-group]')].map((group) => [group.getAttribute('data-group'), ...texts(group, '[data-word]')]);
	await expect.poll(() => container.querySelector('[data-open]')).not.toBeNull();
	press(container, 'open');
	await expect.poll(() => texts(container, '[data-empty]')).toEqual(['nothing']);
	press(container, 'take');
	await expect.poll(words).toEqual([['of 5', 'koala']]);
	press(container, 'take');
	await expect.poll(words).toEqual([['of 5', 'koala'], ['of 6', 'wombat']]);
	press(container, 'take');
	await expect.poll(words).toEqual([['of 5', 'koala', 'panda'], ['of 6', 'wombat']]);
	[...container.querySelectorAll<HTMLElement>('[data-word]')][1]!.click();
	await expect.poll(() => texts(container, '[data-pressed]')).toEqual(['panda']);
	press(container, 'none');
	await expect.poll(() => texts(container, '[data-empty]')).toEqual(['nothing']);
	press(container, 'take');
	await expect.poll(words).toEqual([['of 5', 'koala']]);
}

test('CSR: rows inside the @if of an opened component follow their list', async () => {
	await expectRowsToFollow((await render(Page)).container as HTMLElement);
});

test('SSR resume: rows inside the @if of an opened component follow their list', async () => {
	await expectRowsToFollow((await renderSSR(Page)).container);
});

test('CSR: the same inside a @try', async () => {
	await expectRowsToFollow((await render(TryPage)).container as HTMLElement);
});

test('SSR resume: the same inside a @try', async () => {
	await expectRowsToFollow((await renderSSR(TryPage)).container);
});

test('CSR: rows in rows, of a list that starts empty', async () => {
	await expectGroupsToFollow((await render(TryPage)).container as HTMLElement);
});

test('SSR resume: rows in rows, of a list that starts empty', async () => {
	await expectGroupsToFollow((await renderSSR(TryPage)).container);
});
