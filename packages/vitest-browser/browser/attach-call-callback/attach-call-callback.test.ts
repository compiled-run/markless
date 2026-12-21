import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './panel-page.tsrx';

afterEach(cleanup);

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: the inline form MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED suggests for a callback argument runs it`, async () => {
		const errors: unknown[] = [];
		const onError = (event: ErrorEvent) => errors.push(event.error);
		window.addEventListener('error', onError);
		if (mode === 'CSR') await render(Page);
		else await renderSSR(Page);
		await new Promise((resolve) => setTimeout(resolve, 200));
		document.querySelector<HTMLElement>('[data-panel]')!.click();
		await new Promise((resolve) => setTimeout(resolve, 100));
		window.removeEventListener('error', onError);
		expect(errors.map(String)).toEqual([]);
		expect(document.querySelector('[data-shown]')?.textContent).toBe('false');
	});
