import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Panel from './branch-on-body-const/arms.tsrx';
import People from './branch-on-body-const/rows.tsrx';

afterEach(() => cleanup());

const texts = (root: ParentNode, selector: string) =>
	[...root.querySelectorAll(selector)].map((element) => element.textContent);
const press = (root: ParentNode, name: string) =>
	root.querySelector<HTMLElement>(`[data-${name}]`)!.click();

const row = (opened: boolean, picked: boolean, all: boolean) => [
	...(opened ? ['open', 'not shut'] : ['shut']),
	opened && picked ? 'both' : picked ? 'picked' : 'neither',
	...(all ? ['all'] : []),
	opened ? 'case open' : 'case shut',
];

async function rowsFollowTheirConsts(root: ParentNode) {
	const rows = () => [...root.querySelectorAll('li')].map((li) => texts(li, 'b'));
	await expect.poll(rows).toEqual([row(false, true, true), row(true, false, true)]);
	press(root, 'flip');
	await expect.poll(rows).toEqual([row(true, true, true), row(false, false, true)]);
	press(root, 'choose');
	await expect.poll(rows).toEqual([row(true, false, true), row(false, true, true)]);
	press(root, 'all');
	await expect.poll(rows).toEqual([row(true, false, false), row(false, true, false)]);
	press(root, 'add');
	await expect
		.poll(rows)
		.toEqual([row(true, false, false), row(false, true, false), row(true, false, false)]);
}

async function armsFollowTheirConsts(root: ParentNode) {
	const shown = () => texts(root, 'b');
	await expect.poll(shown).toEqual(['one', 'under two']);
	press(root, 'more');
	await expect.poll(shown).toEqual(['many', 'two']);
	press(root, 'toggle');
	await expect.poll(shown).toEqual([]);
	press(root, 'more');
	press(root, 'toggle');
	await expect.poll(shown).toEqual(['many', 'over two']);
	press(root, 'toggle');
	await expect.poll(shown).toEqual([]);
}

test('CSR: a row tests the consts its body declares', async () => {
	await rowsFollowTheirConsts((await render(People)).container);
});

test('SSR: a row tests the consts its body declares', async () => {
	await rowsFollowTheirConsts((await renderSSR(People)).container);
});

test('CSR: an arm tests its own consts, and closing it leaves the branches inside alone', async () => {
	await armsFollowTheirConsts((await render(Panel)).container);
});

test('SSR: an arm tests its own consts, and closing it leaves the branches inside alone', async () => {
	await armsFollowTheirConsts((await renderSSR(Panel)).container);
});
