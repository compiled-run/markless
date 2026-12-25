import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Imported from './arm-child-list/imported.tsrx';
import Local from './arm-child-list/local.tsrx';

afterEach(() => cleanup());

const press = (root: ParentNode, name: string) =>
	[...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === name)!.click();

async function showsItsOwnRows(container: Element) {
	const rows = () => container.querySelector('ul')?.innerHTML.replace(/<!--.*?-->/g, '');
	press(container, 'Read');
	press(container, 'Show');
	await expect.poll(rows).toBe('<li>-one</li><li>-two</li>');
	press(container, 'Add');
	await expect.poll(rows).toBe('<li>+one</li><li>+two</li><li>+three</li>');
	press(container, 'Show');
	await expect.poll(rows).toBeUndefined();
	press(container, 'Show');
	await expect.poll(rows).toBe('<li>+one</li><li>+two</li><li>+three</li>');
	expect(container.querySelectorAll('i')).toHaveLength(1);
}

test('CSR: an imported component shown by @if draws its own list beside a list of the page', async () =>
	showsItsOwnRows((await render(Imported)).container));
test('SSR: an imported component shown by @if draws its own list beside a list of the page', async () =>
	showsItsOwnRows((await renderSSR(Imported)).container));
test('CSR: a component of the same file shown by @if draws the list it was passed', async () =>
	showsItsOwnRows((await render(Local)).container));
test('SSR: a component of the same file shown by @if draws the list it was passed', async () =>
	showsItsOwnRows((await renderSSR(Local)).container));
