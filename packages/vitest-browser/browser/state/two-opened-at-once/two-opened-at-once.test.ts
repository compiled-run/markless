import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

// One press opens two @ifs that each hold a component: both come, whatever the other has not put on the page yet.
const escaped: string[] = [];
const onError = (event: ErrorEvent) => void escaped.push(String(event.error ?? event.message));
const onRejection = (event: PromiseRejectionEvent) => void escaped.push(String(event.reason));

beforeEach(() => {
	escaped.length = 0;
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);
});
afterEach(() => {
	window.removeEventListener('error', onError);
	window.removeEventListener('unhandledrejection', onRejection);
	cleanup();
});

async function expectBoth(container: ParentNode) {
	const shown = () => ['[data-words]', '[data-icon]'].map((name) => container.querySelector(name)?.textContent ?? null);
	const press = (name: string) => container.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	await expect.poll(() => container.querySelector('[data-edit]')).not.toBeNull();
	for (let time = 0; time < 2; time++) {
		press('edit');
		await expect.poll(shown).toEqual(['KOALA,WOMBAT', 'x 0']);
		press('add');
		await expect.poll(shown).toEqual(['KOALA,WOMBAT,PANDA', 'x 0']);
		press('icon');
		await expect.poll(shown).toEqual(['KOALA,WOMBAT,PANDA', 'x 1']);
		press('edit');
		await expect.poll(shown).toEqual([null, null]);
	}
	expect(escaped).toEqual([]);
}

test('CSR: two @ifs opened by one press both draw their components', async () => {
	await expectBoth((await render(Page)).container as HTMLElement);
});

test('SSR resume: two @ifs opened by one press both draw their components', async () => {
	await expectBoth((await renderSSR(Page)).container);
});
