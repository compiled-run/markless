import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const at = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`);
const shown = () => ({
	door: `${at('door')?.title}: ${at('door')?.textContent}`,
	sign: at('sign')?.textContent,
	text: `${at('text')?.className}: ${at('text')?.textContent}`,
	night: at('night') !== null,
});

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: components of one file that share names each use their own`, async () => {
		await open();
		const start = {
			door: 'open: door never open',
			sign: 'sign open',
			text: 'opened: open come in no',
			night: false,
		};
		expect(shown()).toEqual(start);
		await expect.poll(() => at('text')?.dataset.first).toBe('opened');
		press('turn');
		await expect.poll(shown).toEqual({ ...start, text: 'opened: open come in early' });
		press('later');
		const night = { ...start, sign: 'sign closed', text: 'closed: closed come back early', night: true };
		await expect.poll(shown).toEqual(night);
		press('press-door');
		await expect.poll(shown).toEqual({ ...night, door: 'shut: door never shut' });
		press('turn');
		await expect.poll(shown).toEqual({ ...night, door: 'shut: door never shut', text: 'closed: closed come back yes' });
	});
