import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';
import Visible from './visible.tsui';

// A handler in a list that fails ends the list, also when a `@catch` shows the error: what comes
// after a failed send, such as clearing the draft, must not run.
afterEach(() => cleanup());

const ways = [
	{
		way: 'CSR',
		open: async () => (await render(Page)).container as HTMLElement,
		openVisible: async () => (await render(Visible)).container as HTMLElement,
	},
	{
		way: 'SSR resume',
		open: async () => (await renderSSR(Page)).container as HTMLElement,
		openVisible: async () => (await renderSSR(Visible)).container as HTMLElement,
	},
];

const problem = (container: HTMLElement) => container.querySelector('[data-problem]')?.textContent;
const main = (container: HTMLElement) => container.querySelector<HTMLElement>('main')!;
async function find(container: HTMLElement, name: string) {
	const found = () => container.querySelector<HTMLElement>(`[data-${name}]`);
	await expect.poll(found).not.toBeNull();
	return found()!;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

for (const { way, open, openVisible } of ways) {
	for (const [name, what] of [
		['awaits', 'an async handler'],
		['returns', 'a plain handler that returns a promise'],
		['imported', 'an imported handler'],
		['child', "a child component's handler"],
		['row', "a row's handler"],
	] as const)
		test(`${way}: ${what} that fails into a @catch ends its list, and the draft stays`, async () => {
			const container = await open();
			(await find(container, name)).click();
			await expect.poll(() => problem(container)).toBe('not sent');
			// The page around the element still hears the press, and by then the list is over.
			await expect.poll(() => main(container).dataset.presses).toBe('1');
			expect(main(container).dataset.draft).toBe('hello');
			if (name === 'awaits') expect(main(container).dataset.listRan).toBe('ab');
		});

	test(`${way}: a callback that fails into its own @catch leaves the caller's list running`, async () => {
		const container = await open();
		const button = await find(container, 'callback');
		button.click();
		await expect.poll(() => problem(container)).toBe('not sent');
		await expect.poll(() => button.dataset.ran).toBe('ab');
	});

	test(`${way}: a list inside a @try whose handlers all succeed runs to its end`, async () => {
		const container = await open();
		(await find(container, 'works')).click();
		await expect.poll(() => main(container).dataset.draft).toBe('sent');
		expect(problem(container)).toBeUndefined();
	});

	test(`${way}: an onVisible list ends the same way`, async () => {
		const container = await openVisible();
		await expect.poll(() => problem(container)).toBe('not sent');
		await settle();
		expect(main(container).dataset.listRan).toBe('a');
	});
}
