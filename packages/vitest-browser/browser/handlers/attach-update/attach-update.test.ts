import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './attach-update-page.tsui';
import { notes, type Note } from './behaviors.ts';

const frames = globalThis as { __attachFrame?: number };
let frameLoop = 0;

beforeEach(() => {
	notes().length = 0;
	frames.__attachFrame = 0;
	const tick = () => {
		frames.__attachFrame! += 1;
		frameLoop = requestAnimationFrame(tick);
	};
	frameLoop = requestAnimationFrame(tick);
});
afterEach(() => {
	cancelAnimationFrame(frameLoop);
	cleanup();
});

const of = (name: string, kind?: Note['kind']) =>
	notes().filter((entry) => entry.name === name && (!kind || entry.kind === kind));
const text = () => document.querySelector('[data-text]')?.textContent;
const press = (selector: string) => userEvent.click(document.querySelector<HTMLElement>(selector)!);
const settle = (ms = 150) => new Promise((done) => setTimeout(done, ms));

// Each change below writes the text and the attach inputs in one handler; the count of tracked updates marks each one landing.
async function change(selector: string, updatesAfter: number): Promise<void> {
	await press(selector);
	await expect.poll(() => of('tracked', 'update').length).toBe(updatesAfter);
}

for (const mode of ['SSR', 'CSR'] as const) {
	const mount = () => (mode === 'SSR' ? renderSSR(Page) : render(Page));

	test(`${mode}: a behavior that returns update keeps one instance and gets each change once, after the page's text and in the same frame`, async () => {
		await mount();
		await expect.poll(() => of('tracked', 'setup').length).toBe(1);
		expect(of('tracked', 'setup')[0]!.values).toEqual(['red', 1]);
		const textFrames: number[] = [];
		const watch = new MutationObserver(() => textFrames.push(frames.__attachFrame!));
		watch.observe(document.querySelector('[data-text]')!, {
			subtree: true,
			childList: true,
			characterData: true,
		});

		await change('[data-next]', 1);
		await change('[data-next]', 2);
		await change('[data-next]', 3);
		await change('[data-both]', 4);
		await change('[data-other]', 5);
		watch.disconnect();

		const updates = of('tracked', 'update');
		expect(updates.map((entry) => entry.values)).toEqual([
			['blue', 1, 1],
			['red', 1, 2],
			['blue', 1, 3],
			['green', 2, 4],
			['purple', 2, 5],
		]);
		expect(updates.map((entry) => entry.text)).toEqual([
			'blue-1',
			'red-1',
			'blue-1',
			'green-2',
			'purple-2',
		]);
		expect(updates.map((entry) => entry.frame)).toEqual(textFrames);
		expect(of('tracked', 'setup')).toHaveLength(1);
		expect(of('tracked', 'cleanup')).toHaveLength(0);
		expect(document.querySelector<HTMLElement>('[data-tracked]')?.dataset.color).toBe('purple');

		await press('[data-toggle]');
		await expect.poll(() => of('tracked', 'cleanup').length).toBe(1);
		await press('[data-next]');
		await expect.poll(text).toBe('red-2');
		await settle();
		expect(of('tracked', 'update')).toHaveLength(5);
		expect(of('tracked', 'cleanup')).toHaveLength(1);
	});

	test(`${mode}: a cleanup function, nothing, or an object without update runs again on a change; update alone updates; each row updates in place`, async () => {
		await mount();
		for (const name of ['plain', 'nothing', 'updateOnly', 'cleanupOnly', 'row:a', 'row:b'])
			await expect.poll(() => of(name, 'setup').length).toBe(1);
		expect(of('plain', 'setup')[0]!.values).toEqual(['red']);

		await change('[data-next]', 1);
		await change('[data-both]', 2);
		await expect.poll(() => of('plain', 'setup').length).toBe(3);
		await expect.poll(() => of('nothing', 'setup').length).toBe(3);
		await expect.poll(() => of('cleanupOnly', 'setup').length).toBe(3);
		await expect.poll(() => of('row:b', 'update').length).toBe(2);

		expect(of('plain', 'setup').map((entry) => entry.values)).toEqual([['red'], ['blue'], ['green']]);
		expect(of('plain', 'cleanup')).toHaveLength(2);
		expect(of('nothing', 'setup').map((entry) => entry.values)).toEqual([['red'], ['blue'], ['green']]);
		expect(of('cleanupOnly', 'cleanup')).toHaveLength(2);
		expect(of('updateOnly', 'setup')).toHaveLength(1);
		expect(of('updateOnly', 'update').map((entry) => entry.values)).toEqual([['blue'], ['green']]);
		for (const item of ['a', 'b']) {
			expect(of(`row:${item}`, 'setup')).toHaveLength(1);
			expect(of(`row:${item}`, 'update').map((entry) => entry.values)).toEqual([
				[item, 'blue'],
				[item, 'green'],
			]);
		}

		await press('[data-drop]');
		await expect.poll(() => of('row:a', 'cleanup').length).toBe(1);
		await change('[data-other]', 3);
		await expect.poll(() => of('row:b', 'update').length).toBe(3);
		await settle();
		expect(of('row:a', 'update')).toHaveLength(2);
		expect(of('row:b', 'cleanup')).toHaveLength(0);
	});
}
