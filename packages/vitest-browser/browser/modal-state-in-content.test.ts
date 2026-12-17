import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import BoxPage from './modal-state-in-content/box-page.tsrx';
import DirectPage from './modal-state-in-content/direct-page.tsrx';
import RowsPage from './modal-state-in-content/rows-page.tsrx';

// An attach function in a component reads a subtree shared() element handle another component binds, as a handler does.
afterEach(async () => {
	document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	await new Promise((resolve) => setTimeout(resolve, 0));
	await cleanup();
});

const WAIT = { timeout: 5_000, interval: 10 };

async function eachReaderSeesTheSurface(root: HTMLElement, ids: readonly string[]) {
	const trigger = root.querySelector<HTMLButtonElement>('[data-trigger]')!;
	trigger.click();
	await expect.poll(() => trigger.getAttribute('aria-expanded'), WAIT).toBe('true');
	const surface = root.querySelector<HTMLElement>('[data-surface]')!;
	for (const id of ids) {
		const reader = root.querySelector<HTMLElement>(`[data-ticket="${id}"]`)!;
		await expect
			.poll(() => reader.getAttribute('data-attach-saw'), { ...WAIT, message: `attach in ${id}` })
			.toBe('sheet');
		const press = root.querySelector<HTMLButtonElement>(`[data-press="${id}"]`)!;
		press.click();
		await expect
			.poll(() => press.getAttribute('data-press-saw'), { ...WAIT, message: `handler in ${id}` })
			.toBe('sheet');
	}
	expect(surface.getAttribute('data-attached-by')).toBe(ids.join(' '));
}

test('CSR: an attach in a child reads the handle its ancestor binds', async () => {
	const screen = await render(BoxPage);
	await eachReaderSeesTheSurface(screen.container as HTMLElement, ['one']);
});

test('SSR resume: an attach in a child reads the handle its ancestor binds', async () => {
	const screen = await renderSSR(BoxPage);
	await eachReaderSeesTheSurface(screen.container as HTMLElement, ['one']);
});

test('CSR: a modal rendered in the browser opens, locks page scroll and reads modal.state().contentEl in attach', async () => {
	const errors: unknown[] = [];
	const onError = (event: ErrorEvent) => errors.push(event.error);
	window.addEventListener('error', onError);
	try {
		const screen = await render(DirectPage);
		await eachReaderSeesTheSurface(screen.container as HTMLElement, ['one']);
		expect(document.body.style.overflow).toBe('hidden');
		expect(errors).toEqual([]);
	} finally {
		window.removeEventListener('error', onError);
	}
});

test('SSR resume: a component directly in a modal content reads modal.state().contentEl in attach', async () => {
	const screen = await renderSSR(DirectPage);
	await eachReaderSeesTheSurface(screen.container as HTMLElement, ['one']);
});

test('SSR resume: a component in a keyed list in a modal content reads modal.state().contentEl in attach', async () => {
	const screen = await renderSSR(RowsPage);
	await eachReaderSeesTheSurface(screen.container as HTMLElement, ['one', 'two']);
});
