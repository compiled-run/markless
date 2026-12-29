import { cleanup, render, renderSSR } from '../../src/index.ts';
import { afterEach, expect, test } from 'vitest';
import Boxed from './boxed.tsui';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
/** Each widget: its name, what was picked in it last, and per part the widget it reads and whether it shows as picked. */
const seen = () =>
	[...document.querySelectorAll('[data-tally]')].map((root) => [
		root.getAttribute('data-tally'),
		root.querySelector('output')!.textContent,
		...[...root.querySelectorAll('[data-pick]')].map((part) => ['pick', 'of', 'on'].map((name) => part.getAttribute(`data-${name}`)).join(' ')),
	]);
const want = (ids: readonly string[], last: Readonly<Record<string, string>> = {}) =>
	['one', 'same', 'other'].map((name) => [
		name,
		last[name] ?? 'none',
		...ids.flatMap((id) => (name === 'other' ? [id, `${id}-2`] : [id])).map((id) => `${id} ${name} ${last[name] === id ? 'yes' : 'no'}`),
	]);

for (const mode of ['CSR', 'SSR']) {
	test(`${mode}: rows with one key, in lists of two widgets, each belong to their own`, async () => {
		await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		expect(seen()).toEqual(want(['a']));
		press('[data-add]');
		await expect.poll(seen).toEqual(want(['a', 'n1']));
		const last: Record<string, string> = {};
		for (const [name, id] of [['one', 'n1'], ['same', 'n1'], ['other', 'n1-2']] as const) {
			last[name] = id;
			press(`[data-tally=${name}] [data-pick=${id}]`);
			await expect.poll(seen).toEqual(want(['a', 'n1'], last));
		}
		press('[data-drop]');
		await expect.poll(() => document.querySelectorAll('[data-pick=n1]').length).toBe(0);
		press('[data-add]');
		await expect.poll(() => document.querySelectorAll('[data-pick=n1]').length).toBe(3);
		press('[data-tally=same] [data-pick=a]');
		await expect.poll(seen).toEqual(want(['a', 'n1'], { ...last, same: 'a' }));
	});

	test(`${mode}: lists that start empty, in widgets a component keeps to itself, each find their own`, async () => {
		await (mode === 'CSR' ? render(Boxed) : renderSSR(Boxed));
		const picks = (id: string) =>
			[...document.querySelectorAll(`[data-pick=${id}]`)].map((part) => `${part.getAttribute('data-of')} ${part.getAttribute('data-on')}`);
		press('[data-add]');
		await expect.poll(() => picks('n0')).toEqual(['one no', 'same no', 'inside no']);
		press('[data-tally=same] [data-pick=n0]');
		await expect.poll(() => picks('n0')).toEqual(['one no', 'same yes', 'inside no']);
		press('[data-tally=inside] [data-pick=n0]');
		await expect.poll(() => picks('n0')).toEqual(['one no', 'same yes', 'inside yes']);
		press('[data-show]');
		await expect.poll(() => picks('n0-2')).toEqual(['inside no']);
		press('[data-pick=n0-2]');
		await expect.poll(() => [picks('n0'), picks('n0-2')]).toEqual([['one no', 'same yes', 'inside no'], ['inside yes']]);
		press('[data-drop]');
		await expect.poll(() => document.querySelectorAll('[data-pick]').length).toBe(0);
		press('[data-add]');
		await expect.poll(() => picks('n0')).toEqual(['one no', 'same yes', 'inside no']);
		press('[data-tally=one] [data-pick=n0]');
		await expect.poll(() => picks('n0')).toEqual(['one yes', 'same yes', 'inside no']);
	});
}
