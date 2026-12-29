import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './duplicate-row-key/page.tsui';

afterEach(cleanup);

async function repeatedKeyStaysInItsList(root: ParentNode) {
	const reported = new Set<string>();
	const note = (event: ErrorEvent | PromiseRejectionEvent) => {
		event.preventDefault();
		const failure: unknown = event instanceof ErrorEvent ? event.error : event.reason;
		reported.add((failure as { code?: string }).code ?? String(failure));
	};
	addEventListener('error', note);
	addEventListener('unhandledrejection', note);
	const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
	onTestFinished(() => {
		removeEventListener('error', note);
		removeEventListener('unhandledrejection', note);
		quiet.mockRestore();
	});
	const press = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	const count = () => root.querySelector('[data-count]')!.textContent;
	const rows = () => [...root.querySelectorAll('li')].map((row) => row.textContent);

	press('repeat');
	await expect.poll(count).toBe('3');
	await expect.poll(() => !!root.querySelector('[data-many]')).toBe(true);
	await expect.poll(() => [...reported]).toEqual(['MARKLESS_REPEAT_KEY_DUPLICATE']);
	press('more');
	await expect.poll(count).toBe('4');
	expect(rows()).toEqual(['A', 'B']);
	press('drop');
	await expect.poll(rows).toEqual(['A', 'B', 'C']);
	expect(count()).toBe('3');
	expect([...reported]).toEqual(['MARKLESS_REPEAT_KEY_DUPLICATE']);
}

test('a repeated row key stops only its own list on a page drawn in the browser', async () => {
	await repeatedKeyStaysInItsList((await render(Page)).container);
});

test('a repeated row key stops only its own list on a served page', async () => {
	await repeatedKeyStaysInItsList((await renderSSR(Page)).container);
});
