import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page, type Route } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// A page whose child components each show a value fetched for the member the page itself loads. After a save every value
// loads again, and the page shows the save whichever answer lands last, from the first save after the page loaded.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-save-reload-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/save-reload-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(path: string) {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(server!.origin + path);
	await page.waitForSelector('[data-task="1"]');
	return { page, errors };
}

/** Keeps every request for `name` unanswered until `release`; `fail` answers them with an error instead. */
async function hold(page: Page, name: string) {
	const held: Route[] = [];
	const url = new RegExp(`/api/${name}(\\?|$)`);
	const take = (route: Route) => void held.push(route);
	await page.route(url, take);
	// A request the page gave up on cannot be answered any more.
	const answer = async (by: (route: Route) => Promise<void>) => {
		for (const route of held.splice(0)) await by(route).catch(() => {});
		await page.unroute(url, take);
	};
	return {
		asked: () => expect.poll(() => held.length).toBeGreaterThan(0),
		release: () => answer((route) => route.continue()),
		fail: () => answer((route) => route.fulfill({ status: 500, body: 'no' })),
	};
}

const pressed = (page: Page) =>
	page.locator('[data-task]').evaluateAll((tasks) => tasks.map((task) => task.getAttribute('aria-pressed') === 'true'));
const busy = (page: Page) => page.locator('[aria-busy="true"]').count();
const settled = async (page: Page, tasks: boolean[]) => {
	await expect.poll(() => pressed(page)).toEqual(tasks);
	await expect.poll(() => busy(page)).toBe(0);
};
const flip = (tasks: boolean[], ...ids: number[]) => tasks.map((done, index) => done !== ids.includes(index + 1));

for (const path of ['/', '/arm']) {
	test(`the first, second and third save show on ${path}`, async () => {
		const { page, errors } = await open(path);
		let shown = await pressed(page);
		for (const id of [1, 2, 3]) {
			await page.click(`[data-task="${id}"]`);
			shown = flip(shown, id);
			await settled(page, shown);
		}
		expect(errors).toEqual([]);
		await page.close();
	});

	test(`the first save shows when the member lands before the tasks on ${path}`, async () => {
		const { page, errors } = await open(path);
		const asked: string[] = [];
		page.on('request', (request) => void (request.url().includes('/api/tasks') && asked.push(request.url())));
		const shown = await pressed(page);
		const member = await hold(page, 'member');
		const tasks = await hold(page, 'tasks');
		await page.click('[data-task="1"]');
		await member.asked();
		// The count is fetched for the member, so its answer says the member has landed.
		const landed = page.waitForResponse(/\/api\/count/);
		await member.release();
		await landed;
		await tasks.asked();
		await tasks.release();
		await settled(page, flip(shown, 1));
		expect(asked).toHaveLength(1);
		expect(errors).toEqual([]);
		await page.close();
	});

	test(`a save that also moves what the tasks are fetched for shows when the member lands first on ${path}`, async () => {
		const { page, errors } = await open(path);
		const shown = await pressed(page);
		const member = await hold(page, 'member');
		const tasks = await hold(page, 'tasks');
		await page.click('[data-hide]');
		await member.asked();
		const landed = page.waitForResponse(/\/api\/count/);
		await member.release();
		await landed;
		await tasks.asked();
		await tasks.release();
		await settled(page, flip(shown, 1).slice(0, 2));
		expect(errors).toEqual([]);
		await page.close();
	});

	test(`two saves in quick succession both show on ${path}`, async () => {
		const { page, errors } = await open(path);
		const shown = await pressed(page);
		await page.click('[data-task="1"]');
		await page.click('[data-task="2"]');
		await settled(page, flip(shown, 1, 2));
		expect(errors).toEqual([]);
		await page.close();
	});

	test(`a second save sent while the first one's reload is out shows with it on ${path}`, async () => {
		const { page, errors } = await open(path);
		const shown = await pressed(page);
		const member = await hold(page, 'member');
		await page.click('[data-task="1"]');
		await member.asked();
		const saved = page.waitForResponse(/\/api\/toggle/);
		await page.click('[data-task="2"]');
		await saved;
		await member.release();
		await settled(page, flip(shown, 1, 2));
		expect(errors).toEqual([]);
		await page.close();
	});

	for (const name of ['member', 'tasks'])
		test(`a save whose ${name} reload fails keeps the page usable, and the next save shows both on ${path}`, async () => {
			const { page } = await open(path);
			const shown = await pressed(page);
			const reload = await hold(page, name);
			await page.click('[data-task="1"]');
			await reload.asked();
			await reload.fail();
			await page.waitForSelector(`[data-${name}-failed]`);
			await expect.poll(() => busy(page)).toBe(0);
			expect(await pressed(page)).toHaveLength(3);
			await page.click('[data-task="2"]');
			await settled(page, flip(shown, 1, 2));
			expect(await page.locator(`[data-${name}-failed]`).count()).toBe(0);
			await page.close();
		});
}
