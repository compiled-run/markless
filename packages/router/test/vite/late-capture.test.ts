import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// The test holds every script until the pointer has lifted, as a slow line does for a quick drag.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const PAGE = `import { state } from '@markless/core';

export default function Page() @{
	let seen = state('');
	<main>
		<div
			id="knob"
			style="width: 60px; height: 60px; touch-action: none"
			onPointerDown={(event) => {
				(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
				seen += 'down ';
			}}
			onPointerMove={(event) => { if (event.clientX > 250) seen += 'far '; }}
			onPointerUp={(event) => {
				(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
				seen += 'up@' + Math.round(event.clientX) + ' ';
			}}
			onLostPointerCapture={() => { seen += 'end '; }}
		>Knob</div>
		<button type="button" id="press" onPointerDown={() => { seen += 'pressed '; }} onPointerUp={() => { seen += 'released '; }}>Press</button>
		<output>{seen}</output>
	</main>
}`;

const KNOB = /^down (far )+up@3\d\d end $/;

// A press, and moves on another element: a hover, not a drag.
const HOVER = `export default function Hover() @{
	<main>
		<button type="button" onPointerDown={() => console.log('down')} onPointerUp={() => console.log('up')}>Press</button>
		<div onPointerMove={() => console.log('move')}>Hover</div>
	</main>
}`;

let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-late-capture-'));
	await cp(resolve(import.meta.dirname, '../fixtures/drag-app/document.tsui'), join(root, 'document.tsui'));
	await mkdir(join(root, 'pages'));
	await writeFile(join(root, 'pages/index.tsui'), PAGE);
	await writeFile(join(root, 'pages/hover.tsui'), HOVER);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

test('only a page with a drag carries the script', async () => {
	const html = async (path: string) => (await fetch(server!.origin + path)).text();
	expect(await html('/')).toContain('setPointerCapture');
	expect(await html('/hover')).not.toContain('setPointerCapture');
});

describe.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('a gesture that ends before its code is here, in %s', (_name, type) => {
	let browser: Browser | undefined;
	beforeAll(async () => {
		browser = await launchBrowser(type);
	}, 60_000);
	afterAll(async () => {
		await browser?.close();
	});

	/** Presses `id`, moves `by` pixels to the right and lifts while every script is held, then lets them go. */
	async function flick(id: string, by: number, finger = false): Promise<{ page: Page; errors: string[] }> {
		const page = await browser!.newPage({ viewport: { width: 700, height: 500 }, hasTouch: finger });
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		let open!: () => void;
		const held = new Promise<void>((done) => (open = done));
		await page.route(/\.js(\?|$)/, async (route) => {
			await held;
			await route.continue();
		});
		await page.goto(server!.origin, { waitUntil: 'commit' });
		await page.locator('output').waitFor({ state: 'attached' });
		const box = (await page.locator(id).boundingBox())!;
		const [x, y] = [box.x + 10, box.y + 10];
		if (finger) {
			// Only Chromium's own protocol moves a finger.
			const touch = await page.context().newCDPSession(page);
			const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { x: number; y: number }[]) =>
				touch.send('Input.dispatchTouchEvent', { type, touchPoints });
			await send('touchStart', { x, y });
			for (let step = 1; step <= 6; step++) await send('touchMove', { x: x + (by * step) / 6, y });
			await send('touchEnd');
		} else {
			await page.mouse.move(x, y);
			await page.mouse.down();
			await page.mouse.move(x + by, y, { steps: 6 });
			await page.mouse.up();
		}
		open();
		return { page, errors };
	}
	const seen = (page: Page) => page.locator('output').textContent();

	test('a drag that captures its pointer gets its moves, its release and its end', async () => {
		const { page, errors } = await flick('#knob', 300);
		await expect.poll(() => seen(page), { timeout: 10_000 }).toMatch(KNOB);
		expect(errors).toEqual([]);
		await page.close();
	});

	test.runIf(type === chromium)('a finger that captures is not refused, and its end comes once', async () => {
		const { page, errors } = await flick('#knob', 300, true);
		await expect.poll(() => seen(page), { timeout: 10_000 }).toMatch(KNOB);
		await page.waitForTimeout(300);
		expect(await seen(page)).toMatch(KNOB);
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a quick press in place runs both of its handlers', async () => {
		const { page, errors } = await flick('#press', 5);
		await expect.poll(() => seen(page), { timeout: 10_000 }).toBe('pressed released ');
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a press that slides off and captures nothing is not released on the button', async () => {
		const { page } = await flick('#press', 300);
		await expect.poll(() => seen(page), { timeout: 10_000 }).toBe('pressed ');
		await page.waitForTimeout(300);
		expect(await seen(page)).toBe('pressed ');
		await page.close();
	});
});
