import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, webkit, type Browser, type BrowserType, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// A built page's nested keyed @for lists keep their rows while the async value feeding the enclosing rows refreshes.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-nested-rows-refresh-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/nested-rows-refresh-app'), root, { recursive: true });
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

// Nested lists by where they sit in the enclosing row: in a @switch arm, over a plain path, directly in the row,
// in an @if arm, in a component the row renders, keyed by joined fields, and rows with attach.
const lists = ['switch', 'path', 'row', 'if', 'component', 'joined', 'attach'] as const;

type Change = { readonly removed: string[]; readonly added: string[] };
type Seen = {
	readonly deliveries: Record<string, Change[]>;
	readonly replaced: Record<string, string[]>;
	readonly shown: Record<string, string>;
};

// Polls once and records, per list, each MutationObserver delivery of its rows and which rows are new elements.
async function poll(page: Page, trigger: 'button' | 'timer', changed = false): Promise<Seen> {
	// Read before the refresh starts: its loads take a few milliseconds and can finish before a later read.
	const loaded = await page.locator('[data-loaded]').textContent();
	await page.evaluate(
		({ trigger, changed }) => {
			const listOf = (node: Node) => (node as HTMLElement).dataset.list ?? '';
			const keyed = () =>
				new Map(
					[...document.querySelectorAll<HTMLElement>('[data-list] > li')].map((row) => [
						`${listOf(row.parentElement!)} ${row.dataset.key}`,
						row,
					]),
				);
			const before = keyed();
			const deliveries: Record<string, Change[]> = {};
			const rows = (nodes: NodeList) => [...nodes].flatMap((node) => (node instanceof HTMLLIElement ? [node.dataset.key!] : []));
			const observer = new MutationObserver((records) => {
				const seen: Record<string, Change> = {};
				for (const record of records) {
					const list = listOf(record.target);
					if (!list) continue;
					const change = (seen[list] ??= { removed: [], added: [] });
					change.removed.push(...rows(record.removedNodes));
					change.added.push(...rows(record.addedNodes));
				}
				for (const [list, change] of Object.entries(seen)) (deliveries[list] ??= []).push(change);
			});
			observer.observe(document.querySelector('main')!, { childList: true, subtree: true });
			const host = window as unknown as { __changed?: true; __poll: () => void; __seen: () => Seen };
			host.__seen = () => {
				observer.disconnect();
				const after = keyed();
				const replaced: Record<string, string[]> = {};
				for (const [name, row] of after)
					if (before.get(name) !== row) (replaced[name.split(' ')[0]!] ??= []).push(row.dataset.key!);
				const shown: Record<string, string> = {};
				for (const list of document.querySelectorAll<HTMLElement>('[data-list]'))
					shown[list.dataset.list!] = [shown[list.dataset.list!], [...list.children].map((row) => (row as HTMLElement).dataset.key).join(',')]
						.filter((each) => each !== undefined)
						.join(' ');
				return { deliveries, replaced, shown };
			};
			if (changed) host.__changed = true;
			if (trigger === 'timer') setTimeout(() => host.__poll());
			else document.querySelector<HTMLButtonElement>('[data-poll]')!.click();
		},
		{ trigger, changed },
	);
	await page.waitForFunction((loaded) => document.querySelector('[data-loaded]')?.textContent !== loaded, loaded);
	await page.waitForTimeout(100);
	return page.evaluate(() => (window as unknown as { __seen: () => Seen }).__seen());
}

const engines: ReadonlyArray<readonly [string, BrowserType]> = [
	['chromium', chromium],
	['webkit', webkit],
];

for (const [name, type] of engines) {
	describe(`nested rows across a refresh (${name})`, () => {
		let browser: Browser;
		beforeAll(async () => {
			browser = await launchBrowser(type);
		});
		afterAll(async () => {
			await browser?.close();
		});

		async function open() {
			const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			await page.goto(server!.origin + '/');
			await page.waitForSelector('[data-list] li');
			await page.waitForFunction(() => '__poll' in window);
			return { page, errors };
		}

		for (const trigger of ['button', 'timer'] as const)
			test(`a refresh to equal data writes no nested row (${trigger})`, async () => {
				const { page, errors } = await open();
				for (let refresh = 0; refresh < 3; refresh++) {
					const seen = await poll(page, trigger);
					expect(seen.deliveries, `refresh ${refresh}`).toEqual({});
					expect(seen.replaced, `refresh ${refresh}`).toEqual({});
				}
				expect(errors).toEqual([]);
				await page.close();
			});

		test('a refresh to changed data writes only the nested rows that changed, in one delivery', async () => {
			const { page, errors } = await open();
			const seen = await poll(page, 'timer', true);
			// The lists in a row arm or a child component do not follow a refreshed item in a built page yet, so only these show the change.
			expect(seen.shown).toMatchObject({ row: '3-d,3-e 2-c,2-a,2-n ', joined: '3-d,3-e 2-c,2-a,2-n ', attach: '3-d,3-e 2-c,2-a,2-n ' });
			for (const list of ['row', 'joined', 'attach']) {
				const [delivery, ...later] = seen.deliveries[list] ?? [];
				expect(later, list).toEqual([]);
				const { removed, added } = delivery ?? { removed: [], added: [] };
				// The dropped row goes, the new one comes, and a moved row leaves and returns in the same delivery.
				expect(removed.filter((key) => !added.includes(key)), list).toEqual(['2-b']);
				expect(added.filter((key) => !removed.includes(key)), list).toEqual(['2-n']);
				expect(seen.replaced[list], list).toEqual(['2-n']);
			}
			for (const list of lists)
				for (const { removed, added } of seen.deliveries[list] ?? [])
					for (const key of [...removed, ...added]) expect(key, list).not.toMatch(/^3-|^[vw]$/);
			expect(errors).toEqual([]);
			await page.close();
		});
	});
}
