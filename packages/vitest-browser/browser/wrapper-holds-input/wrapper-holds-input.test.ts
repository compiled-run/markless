import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const DRAWN = ['alone', 'before', 'after', 'boxed', 'holds-label', 'holds-help', 'holds-own', 'twice', 'late-label', 'first'];
const LATE = ['opened', 'second'];

/** What each widget still lacks: a label that names its input, or an input described by its help. */
const wrong = () =>
	[...document.querySelectorAll('[data-root]')].flatMap((root) => {
		const input = root.querySelector('input')!,
			label = root.querySelector('label'),
			help = root.querySelector('[data-help]')!,
			name = root.getAttribute('data-root');
		return [
			...(label?.control === input ? [] : [`${name} label`]),
			...(help.id && input.getAttribute('aria-describedby') === help.id ? [] : [`${name} help`]),
		];
	});
const names = () => [...document.querySelectorAll('[data-root]')].map((root) => root.getAttribute('data-root')!).sort();
const ids = () => [...document.querySelectorAll('[id^="mx-"]')].map((part) => part.id);

for (const mode of ['CSR', 'SSR'])
	test(`${mode}: parts a component holds and parts handed to it as children find each other`, async () => {
		await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		expect(names()).toEqual([...DRAWN].sort());
		expect(wrong()).toEqual(['late-label label']);
		document.querySelector('button')!.click();
		await expect.poll(names).toEqual([...DRAWN, ...LATE].sort());
		await expect.poll(wrong).toEqual([]);
		expect(new Set(ids()).size).toBe(ids().length);
	});
