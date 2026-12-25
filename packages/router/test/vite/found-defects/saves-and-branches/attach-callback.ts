import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';

// `attach` on an element in a @for row makes an app build its browser code twice, so this page stays out of defects-app.

function tests({ origin, browser }: SharedApp) {
	test('an attach and an onVisible call the callbacks their component was handed', async () => {
		const page = await browser().newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('console', (message) => {
			if (message.type() === 'error') errors.push(message.text());
		});
		await page.goto(`${origin()}/attach-callback`);
		const picked = () => page.locator('[data-picked]').textContent();
		await expect.poll(picked).toBe('shown;');
		const ping = async (id: string, logged: string) => {
			const before = await picked();
			// The behaviour starts on its own after load, so the ping repeats until it is heard.
			await expect
				.poll(async () => {
					if ((await picked()) === before) await page.dispatchEvent(`[data-ping="${id}"]`, 'ping');
					return picked();
				}, { interval: 250 })
				.toBe(before + logged);
		};
		await ping('one', 'direct one;');
		await ping('panel', 'panel;');
		await ping('listen', 'ping;');
		await ping('row-a', 'a row-a;');
		await page.click('[data-rename]');
		await page.click('[data-add]');
		await ping('two', 'direct two;');
		await ping('row-b', 'b row-b;');
		await ping('own-b', 'own b;');
		expect(errors).toEqual([]);
		await page.close();
	});
}

export const attachCallback: FoundDefects = { fixture: 'attach-callback-app', tests };
