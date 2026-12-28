import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import More from './rest-into-late/more.tsui';
import Page from './rest-into-late/page.tsui';
import Rows from './rest-into-late/rows.tsui';

afterEach(cleanup);

const at = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const named = '[title]:not([data-at])';

for (const mode of ['CSR', 'SSR'])
	for (const [name, part] of [['if', '[data-at=if]'], ['nested', '[data-at=nested]'], ['row', '[data-at=row]'], ['named', named]] as const) {
		test(`${mode} ${name}: a handler handed on to a part drawn later runs`, async () => {
			await (mode === 'CSR' ? render(Page) : renderSSR(Page));
			at('[data-open]').click();
			await expect.poll(() => at(part)?.title).toBe('one');
			at(part).click();
			await expect.poll(() => at('output').textContent).toBe(name);
		});

		test(`${mode} ${name}: a value handed on to a part drawn later follows its state`, async () => {
			await (mode === 'CSR' ? render(Page) : renderSSR(Page));
			at('[data-open]').click();
			await expect.poll(() => at(part)?.title).toBe('one');
			at('[data-retitle]').click();
			await expect.poll(() => at(part)?.title).toBe('two');
		});
	}

const pauses = {
	'at once': () => undefined,
	'a moment later': () => Promise.resolve(),
	'in the next task': () => new Promise((settled) => setTimeout(settled)),
};

for (const mode of ['CSR', 'SSR'])
	for (const [when, pause] of Object.entries(pauses))
		test(`${mode}: a value that changes ${when}, while the parts are still being drawn, arrives in all of them`, async () => {
			await (mode === 'CSR' ? render(Page) : renderSSR(Page));
			at('[data-open]').click();
			await pause();
			at('[data-retitle]').click();
			await expect
				.poll(() => ['[data-at=if]', '[data-at=nested]', '[data-at=row]', named].map((part) => at(part)?.title))
				.toEqual(['two', 'two', 'two', 'two']);
		});

for (const mode of ['CSR', 'SSR'])
	for (const [when, pause] of Object.entries(pauses))
		test(`${mode}: presses that follow ${when}, while rows with such parts are still being drawn, all arrive`, async () => {
			await (mode === 'CSR' ? render(Rows) : renderSSR(Rows));
			const shown = () =>
				Object.fromEntries(
					['named', 'rest'].map((list) => [
						list,
						[...document.querySelectorAll(`[data-list=${list}] li`)]
							.map((row) => [...row.querySelectorAll('button')].map((part) => part.title).join(''))
							.join(' '),
					]),
				);
			for (const press of ['add', 'tag', 'first', 'name', 'add']) {
				at(`[data-${press}]`).click();
				await pause();
			}
			await expect.poll(shown).toEqual({ named: 'xbc xbc xbc xbc', rest: 'xbc xbc xbc xbc' });
			at('[data-list=rest] li:first-child button').click();
			await expect.poll(() => at('output').textContent).toBe('x');
		});

for (const mode of ['CSR', 'SSR']) {
	const show = () => (mode === 'CSR' ? render(More) : renderSSR(More));
	const works = async (name: string) => {
		const part = `[data-at=${name}]`;
		await expect.poll(() => at(part)?.title).toBe('one');
		at(part).click();
		await expect.poll(() => at('output').textContent).toBe(name);
		at('[data-retitle]').click();
		await expect.poll(() => at(part)?.title).toBe('two');
	};

	test(`${mode}: works in a block inside a block that opened`, async () => {
		await show();
		at('[data-open]').click();
		await expect.poll(() => at('section [data-fold]')).not.toBeNull();
		at('section [data-fold]').click();
		await works('deep');
	});

	test(`${mode}: works in a @try that settled`, async () => {
		await show();
		await works('try');
	});

	test(`${mode}: works in a block of a row added later`, async () => {
		await show();
		at('[data-row]').click();
		await expect.poll(() => document.querySelectorAll('li').length).toBe(1);
		at('li [data-fold]').click();
		await works('r0');
	});

	test(`${mode}: a block open from the start keeps one handler when it closes and opens again`, async () => {
		await show();
		const part = '[data-at=shown]', fold = () => at(part)?.previousElementSibling as HTMLElement;
		at(part).click();
		await expect.poll(() => at('output').textContent).toBe('shown');
		const toggle = fold();
		toggle.click();
		await expect.poll(() => at(part)).toBeNull();
		at('[data-retitle]').click();
		toggle.click();
		await expect.poll(() => at(part)?.title).toBe('two');
		at(part).click();
		await expect.poll(() => at('output').textContent).toBe('shown shown');
	});

	test(`${mode}: a form in a block cancels its first submit in time`, async () => {
		await show();
		at('[data-ask]').click();
		await expect.poll(() => at('[data-send]')).not.toBeNull();
		at('[data-send]').click();
		await expect.poll(() => at('output').textContent).toBe('sent');
		at('[data-send]').click();
		await expect.poll(() => at('output').textContent).toBe('sent sent');
	});

	test(`${mode}: an element handle reaches a part in a block`, async () => {
		await show();
		at('aside [data-fold]').click();
		await expect.poll(() => at('[data-at=handle]')).not.toBeNull();
		at('[data-reach]').click();
		await expect.poll(() => document.activeElement).toBe(at('[data-at=handle]'));
	});

	test(`${mode}: a component that is drawn late hands its own handler on into a block`, async () => {
		await show();
		at('[data-open]').click();
		await expect.poll(() => at('article [data-fold]')).not.toBeNull();
		at('article [data-fold]').click();
		await expect.poll(() => at('[data-at=panel]')?.title).toBe('count 0');
		at('[data-at=panel]').click();
		await expect.poll(() => at('[data-at=panel]').title).toBe('count 1');
		at('[data-at=panel]').click();
		await expect.poll(() => at('[data-at=panel]').title).toBe('count 2');
		expect(at('output').textContent).toBe('done done');
	});
}
