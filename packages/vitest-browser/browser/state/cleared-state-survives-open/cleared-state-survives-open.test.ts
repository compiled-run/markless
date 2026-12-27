import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { Page } from './page.tsui';

afterEach(cleanup);

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () => ['picked', 'info'].map((name) => document.querySelector(`[data-${name}]`)?.textContent);

const mounts = [
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
] as const;

test.each(mounts)('%s: an @if opened again leaves a cleared component beside it cleared', async (_, mount) => {
	await mount();
	press('toggle');
	await expect.poll(shown).toEqual(['red', '1']);
	press('toggle');
	await expect.poll(shown).toEqual(['red', undefined]);
	press('clear');
	await expect.poll(shown).toEqual(['none', undefined]);
	press('toggle');
	await expect.poll(shown).toEqual(['none', '1']);
});

test.each(mounts)('%s: the first @if opened leaves a cleared component beside it cleared', async (_, mount) => {
	await mount();
	press('clear');
	await expect.poll(shown).toEqual(['none', undefined]);
	press('toggle');
	await expect.poll(shown).toEqual(['none', '1']);
});
