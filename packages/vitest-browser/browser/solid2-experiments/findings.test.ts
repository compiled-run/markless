import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR, renderStream } from '../../src/index.ts';
import { reset } from '../matched-values/gates.ts';
import { poll, text } from '../async-uc-witnesses/support.ts';
import { NestedPage } from './nested-page.tsrx';
import { SameFileProp } from './same-file-prop.tsrx';
import { SelectDerived } from './select-derived.tsrx';

// Shapes met while rebuilding the Solid 2 experiments, each cut down to its smallest form.
afterEach(() => {
	reset();
	cleanup();
});

test('a streamed first load serves the outer @pending in the shell, and no leaf @pending', async () => {
	const { shell } = await renderStream(NestedPage);
	expect(shell).toContain('data-outer-pending');
	expect(shell).not.toContain('data-inner-pending');
});

// Fails on main: a ready arm waits for every nested value before it streams (PR #672 calls this a stopgap).
test.fails('a streamed first load shows a slow leaf @pending once the outer value is ready', async () => {
	const { appends } = await renderStream(NestedPage);
	const outer = appends.find((chunk) => chunk.includes('data-outer='));
	expect(outer).toContain('data-inner-pending');
});

// Fails on main: another component in the file destructuring a prop named like the state hides the state.
test.fails('a computed reads its own state when another component in the file has a prop of the same name', async () => {
	const container = (await render(SameFileProp)).container as HTMLElement;
	await expect.poll(() => text(container, '[data-title]'), poll).toBe('Notes for photos');
});

// Fails on main: the server render throws "first is not defined".
test.fails('a select whose value is a computed over an async value renders on the server', async () => {
	const container = (await renderSSR(SelectDerived)).container as HTMLElement;
	expect(text(container, '[data-first]')).toBe('s');
});

test('a select whose value is a computed over an async value renders in the browser', async () => {
	const container = (await render(SelectDerived)).container as HTMLElement;
	await expect.poll(() => text(container, '[data-first]'), poll).toBe('s');
	expect(container.querySelector<HTMLSelectElement>('[data-size]')?.value).toBe('s');
});
