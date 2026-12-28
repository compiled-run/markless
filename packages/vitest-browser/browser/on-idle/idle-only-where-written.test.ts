import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderCsrIslands } from '../../src/index.ts';
import { App as InArm } from './idle-part-in-arm.tsui';
import PassedOn from './idle-passed-on.tsui';
import { App as InRowArm } from './idle-part-in-row-arm.tsui';
import { App as InRow } from './idle-part-in-row.tsui';
import { App as InTry } from './idle-part-in-try.tsui';
import { Plain } from './without-idle.tsui';

const host = globalThis as typeof globalThis & { __idleArmRuns?: number };
const settle = (ms = 100) => new Promise((done) => setTimeout(done, ms));

function holdIdle() {
	const queued: Array<() => void> = [];
	Object.defineProperty(Element.prototype, '__mClock', {
		configurable: true,
		get: () => ({
			frame: (run: () => void) => run(),
			idle: (run: () => void) => queued.push(run),
		}),
	});
	return {
		get pending() {
			return queued.length;
		},
		release() {
			for (const run of queued.splice(0)) run();
		},
		restore: () => delete (Element.prototype as { __mClock?: unknown }).__mClock,
	};
}

let idle: ReturnType<typeof holdIdle> | undefined;
afterEach(() => {
	idle?.restore();
	idle = undefined;
	delete host.__idleArmRuns;
});

test('a page without onIdle asks for no idle time because another module has one', async () => {
	idle = holdIdle();
	const { container } = await render(Plain);
	await settle();
	expect(idle.pending).toBe(0);
	const page = container as unknown as HTMLElement;
	page.querySelector('button')!.click();
	await expect.poll(() => page.querySelector('p')?.textContent).toBe('pressed');
});

for (const [name, open, runs] of [
	['a component in a list row', () => render(InRow), 2],
	['a component in an open @if', () => render(InArm), 1],
	['a component in an @if of a list row', () => render(InRowArm), 1],
	['an element of a component that is handed it', () => render(PassedOn), 1],
	['one of two components drawn as one page', () => renderCsrIslands([Plain, InArm]), 1],
] as const)
	test(`onIdle on ${name} still runs once the page is idle`, async () => {
		idle = holdIdle();
		await open();
		await expect
			.poll(() => {
				idle!.release();
				return host.__idleArmRuns ?? 0;
			})
			.toBe(runs);
	});

for (const [name, open] of [
	['an @if', () => render(InArm)],
	['a @try', () => render(InTry)],
] as const)
	test(`a page with ${name} taken away while its first idle work loads ends without an error`, async () => {
		const failures: unknown[] = [];
		const note = (event: PromiseRejectionEvent) => {
			event.preventDefault();
			failures.push(event.reason);
		};
		addEventListener('unhandledrejection', note);
		try {
			idle = holdIdle();
			// The start loads and runs in steps; the page goes at each of them in turn.
			for (let steps = 0; steps < 40; steps++) {
				await open();
				expect(idle.pending).toBeGreaterThan(0);
				idle.release();
				for (let step = 0; step < steps; step++) await Promise.resolve();
				await cleanup();
				await settle(10);
			}
			await settle(300);
			expect(failures).toEqual([]);
		} finally {
			removeEventListener('unhandledrejection', note);
		}
	});
