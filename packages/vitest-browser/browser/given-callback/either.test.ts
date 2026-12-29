import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import EitherPage from './either.tsui';

// A prop that holds a callback in one place and a plain value in another is told apart in each.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const) {
	const show = async () => {
		const { container } = await (mode === 'served' ? renderSSR(EitherPage) : render(EitherPage));
		return {
			either: (name: string) => {
				const card = container.querySelector(`[data-either="${name}"]`);
				const button = card?.querySelector('button');
				return [button?.textContent, button?.title, card?.querySelector('b')?.textContent];
			},
			described: (name: string) => [...container.querySelectorAll(`[data-described="${name}"] :is(b, i)`)].map((node) => node.textContent),
			boxed: () => container.querySelector('[data-card="plain boxed"]')!.textContent!.trim(),
			press: (selector: string) => container.querySelector<HTMLElement>(selector)!.click(),
			said: () => container.querySelector('output')!.textContent,
		};
	};

	test(`${mode}: a prop that is text here and a callback there answers with what it holds`, async () => {
		const { either, press, said } = await show();
		expect(either('text')).toEqual(['Delete true 1', 'some', 'some']);
		expect(either('callback')).toEqual(['function true 1', 'some', 'some']);
		press('[data-either="callback"] button');
		await expect.poll(said).toBe('callback');
	});

	test(`${mode}: text that state empties is followed`, async () => {
		const { either, press } = await show();
		expect(either('state')).toEqual(['Delete true 1', 'some', 'some']);
		press('[data-flip]');
		await expect.poll(() => either('state')).toEqual([' true 2', 'none', 'none']);
		press('[data-flip]');
		await expect.poll(() => either('state')).toEqual(['Delete true 3', 'some', 'some']);
		press('[data-late]');
		await expect.poll(() => either('late state')).toEqual(['Delete true 3', 'some', 'some']);
		press('[data-flip]');
		await expect.poll(() => either('late state')).toEqual([' true 4', 'none', 'none']);
	});

	test(`${mode}: the props as a whole hold a callback only where one was given`, async () => {
		const { described, press } = await show();
		expect([described('given'), described('none')]).toEqual([['given has one', 'given'], ['none has none', 'not given']]);
		press('[data-late]');
		await expect.poll(() => described('late given')).toEqual(['late given has one', 'given']);
		expect(described('late none')).toEqual(['late none has none', 'not given']);
	});

	test(`${mode}: props spread from an object without the callback hand on none`, async () => {
		const { boxed } = await show();
		expect(boxed()).toBe('none');
	});
}
