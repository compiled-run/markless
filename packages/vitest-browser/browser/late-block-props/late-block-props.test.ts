import { render, renderSSR } from '../../src/index.ts';
import { expect, test } from 'vitest';
import Page from './page.tsui';
import ShapesPage from './shapes-page.tsui';

const SHAPES = {
	plain: ['Name', null],
	'in-box': ['Name', null],
	'box-text': ['Name', null],
	'box-title': ['x', 'Name'],
	'box-prop': ['x', 'Name'],
	'box-rest': ['Name', 'Hint'],
	'in-group': ['Name', null],
	'tag-text': ['Name', null],
	'group-prop': ['x', null],
	'group-rest': ['Name', null],
	'group-box': ['x', 'Hint'],
	joined: ['NAME', 'Name!'],
};

const press = (selector: string) => {
	for (const button of document.querySelectorAll<HTMLElement>(selector)) button.click();
};

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: a block that opens later has the props its component was handed`, async () => {
		if (mode === 'CSR') await render(Page);
		else await renderSSR(Page);
		press('button');
		const at = (id: string) => document.querySelector(`[data-testid="${id}"]`);
		for (const id in SHAPES) await expect.poll(() => at(id)).not.toBeNull();
		expect(
			Object.fromEntries(Object.keys(SHAPES).map((id) => [id, [at(id)!.textContent, at(id)!.getAttribute('title')]])),
		).toEqual(SHAPES);
		const within = (id: string) => at(id)!.querySelector('[data-testid]')!;
		for (const id of ['around', 'around-named'])
			expect([id, within(id).textContent, within(id).getAttribute('title')]).toEqual([id, 'Name', 'Hint']);
		expect(within('around-prop').getAttribute('title')).toBe('Name');
		expect(at('group-prop')!.getAttribute('data-name')).toBe('Name');
	});

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: so has an @else, a @switch, a nested block, a list, a new row and a @try, and a component of the same file`, async () => {
		if (mode === 'CSR') await render(ShapesPage);
		else await renderSSR(ShapesPage);
		press('[data-open]');
		const seen = (name: string) =>
			[...document.querySelectorAll(`[data-near=${name}]`)].map((node) => [node.textContent, node.getAttribute('title')]);
		for (const name of ['else', 'switch', 'added', 'tried', 'whole']) await expect.poll(() => seen(name)).toEqual([['Name', 'Hint']]);
		await expect.poll(() => document.querySelector('[data-near=own-named] [title=Hint]')?.textContent).toBe('Name');
		await expect.poll(() => seen('rows')).toEqual([['Name', 'Hint'], ['Name', 'Hint']]);
		await expect.poll(() => seen('over')).toEqual([['Name', 'Name']]);
		press('[data-inner]');
		await expect.poll(() => seen('nested')).toEqual([['Name', 'Hint']]);
	});
