import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An app-scoped shared() in lib/choice.tsui read by three routes; its browser instance lives for the document.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
const servers: Record<'region' | 'document', BuiltServer | undefined> = {
	region: undefined,
	document: undefined,
};
let browser: Browser | undefined;

// The same app twice: its page swaps as a region, and, with a document that reads its props, as the whole body.
async function serveApp(mode: 'region' | 'document'): Promise<BuiltServer> {
	const root = await mkdtemp(join(tmpdir(), `markless-shared-navigation-${mode}-`));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/shared-navigation-app'), root, {
		recursive: true,
	});
	if (mode === 'document')
		await writeFile(
			join(root, 'document.tsui'),
			'export default function Document(props) @{ <html><head><meta charset="utf-8" /></head><body data-path={props.url.pathname}>{props.children}</body></html> }\n',
		);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	// The region app builds as a deployed one does, the other under the test run's own NODE_ENV.
	if (mode === 'region') vi.stubEnv('NODE_ENV', 'production');
	try {
		await buildFixture({ root });
	} finally {
		vi.unstubAllEnvs();
	}
	return startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}

beforeAll(async () => {
	// One after the other: the first sets NODE_ENV for its build.
	servers.region = await serveApp('region');
	servers.document = await serveApp('document');
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await Promise.all(Object.values(servers).map((server) => server?.close()));
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

async function open(
	path: string,
	mode: 'region' | 'document' = 'region',
): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	await page.goto(`${servers[mode]!.origin}${path}`);
	await page.waitForLoadState('networkidle');
	return { page, errors };
}

const origin = () => servers.region!.origin;

type Frame = {
	readonly title?: string;
	readonly shown?: string;
	readonly mode?: string;
	readonly badge?: string;
};

const shown = (page: Page) =>
	page.evaluate(() => document.querySelector('[data-shown]')?.textContent);

const title = (page: Page, text: string) =>
	page.waitForFunction(
		(want) => document.querySelector('[data-title]')?.textContent === want,
		text,
	);

// Records what every frame is about to paint, until `recordedFrames()` reads them.
const recordFrames = (page: Page) =>
	page.evaluate(() => {
		const host = globalThis as { __frames?: Frame[]; __recording?: boolean };
		host.__frames = [];
		host.__recording = true;
		const tick = () => {
			const mode = document.querySelector('[data-mode]');
			host.__frames!.push({
				badge: document.querySelector('[data-badge]')?.textContent ?? undefined,
				title: document.querySelector('[data-title]')?.textContent ?? undefined,
				shown: document.querySelector('[data-shown]')?.textContent ?? undefined,
				mode: mode ? `${mode.getAttribute('data-mode')}/${mode.textContent}` : undefined,
			});
			if (host.__recording) requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});

const recordedFrames = (page: Page) =>
	page.evaluate(() => {
		const host = globalThis as { __frames?: Frame[]; __recording?: boolean };
		host.__recording = false;
		return host.__frames ?? [];
	});

const settleFrames = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<void>((done) =>
				requestAnimationFrame(() => requestAnimationFrame(() => done())),
			),
	);

test.each(['region', 'document'] as const)('a value set on one page is the value every frame of the next page shows after an in-place navigation (%s swap)', async (mode) => {
	const { page, errors } = await open('/', mode);
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	await recordFrames(page);
	await page.click('[data-go-next]');
	await title(page, 'Next');
	await settleFrames(page);
	const frames = (await recordedFrames(page)).filter((frame) => frame.title === 'Next');
	expect(frames.length).toBeGreaterThan(0);
	expect(frames.filter((frame) => frame.shown !== 'manual')).toEqual([]);
	expect(frames.filter((frame) => frame.mode !== 'chosen/chosen')).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a value set on one page survives a page that never reads it and shows on the next page that does', async () => {
	const { page, errors } = await open('/');
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	await page.click('[data-go-empty]');
	await title(page, 'Empty');
	expect(await shown(page)).toBeUndefined();
	await recordFrames(page);
	await page.click('[data-go-next]');
	await title(page, 'Next');
	await settleFrames(page);
	const frames = (await recordedFrames(page)).filter((frame) => frame.title === 'Next');
	expect(frames.length).toBeGreaterThan(0);
	expect(frames.filter((frame) => frame.shown !== 'manual' || frame.mode !== 'chosen/chosen')).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a page that only reads the instance, and a widget seeded from it, show the live value in every frame', async () => {
	const { page, errors } = await open('/');
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	await recordFrames(page);
	await page.click('[data-go-plain]');
	await title(page, 'Plain');
	await settleFrames(page);
	const frames = (await recordedFrames(page)).filter((frame) => frame.title === 'Plain');
	expect(frames.length).toBeGreaterThan(0);
	expect(
		frames.filter(
			(frame) =>
				frame.shown !== 'manual' || frame.mode !== 'chosen/chosen' || frame.badge !== 'manual',
		),
	).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a press that changes a list and a text shows both, and the next page shows them with the @if they open', async () => {
	const { page, errors } = await open('/notes');
	const read = () =>
		page.evaluate(() =>
			[...document.querySelectorAll('[data-notes] :is(p, li)')].map((element) => element.textContent),
		);
	const loaded = ['two notes', 'some', 'first', 'second'];
	expect(await read()).toEqual(['none']);
	await page.click('[data-load]');
	await expect.poll(read).toEqual(loaded);
	await page.click('[data-go-pinned]');
	await title(page, 'Pinned');
	await expect.poll(read).toEqual(loaded);
	expect(errors).toEqual([]);
	await page.close();
});

test('an @if after a list keeps its own place when the next page draws the kept rows as it wakes', async () => {
	const { page, errors } = await open('/tasks');
	const rows = () =>
		page.evaluate(() =>
			[...document.querySelectorAll('[data-tasks] li')].map((row) => row.textContent!.trim()),
		);
	const loaded = ['urgentfirst', 'second'];
	await page.click('[data-load]');
	await expect.poll(rows).toEqual(loaded);
	for (const next of ['Next', 'Tasks', 'Next']) {
		await page.click('[data-go]');
		await title(page, next);
		await page.click('[data-send]');
		await page.click('[data-toggle]');
		await expect.poll(() => page.textContent('[data-sent]')).toBe('1');
		await expect.poll(() => page.textContent('[data-tasks] i')).toBe('closed');
		expect(await rows()).toEqual(loaded);
	}
	expect(errors).toEqual([]);
	await page.close();
});

test('a list row whose component reads the store leaves the store as it is', async () => {
	const { page, errors } = await open('/orders');
	const cards = () =>
		page.evaluate(() => [...document.querySelectorAll('[data-card]')].map((card) => card.textContent));
	const status = () => page.textContent('[data-status]');
	await page.click('[data-load]');
	await expect.poll(status).toBe('live 0');
	await page.click('[data-go]');
	await title(page, 'List');
	const painted = page.evaluate(
		() =>
			new Promise<string[]>((done) => {
				const seen: string[] = [];
				new MutationObserver((records) => {
					for (const record of records)
						for (const node of record.addedNodes)
							seen.push(node.textContent!);
					if (seen.includes('second')) done(seen);
				}).observe(document.querySelector('ul')!, { childList: true, subtree: true });
				setTimeout(() => done(seen), 5000);
			}),
	);
	await page.click('[data-add]');
	expect(await painted).toEqual(['second']);
	await expect.poll(cards).toEqual(['first', 'second']);
	await expect.poll(status).toBe('live 50');
	expect(errors).toEqual([]);
	await page.close();
});

test('the next page writes the kept instance, and its handlers read the live value', async () => {
	const { page, errors } = await open('/');
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	await page.click('[data-go-next]');
	await title(page, 'Next');
	await page.click('[data-auto]');
	await expect.poll(() => shown(page)).toBe('auto');
	await page.click('[data-go-home]');
	await title(page, 'Home');
	expect(await shown(page)).toBe('auto');
	expect(errors).toEqual([]);
	await page.close();
});

test('Back and Forward keep the live value, in every frame', async () => {
	const { page, errors } = await open('/');
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	await page.click('[data-go-next]');
	await title(page, 'Next');
	await page.click('[data-auto]');
	await expect.poll(() => shown(page)).toBe('auto');
	await recordFrames(page);
	await page.goBack();
	await title(page, 'Home');
	await settleFrames(page);
	const back = (await recordedFrames(page)).filter((frame) => frame.title === 'Home');
	expect(back.length).toBeGreaterThan(0);
	expect(back.filter((frame) => frame.shown !== 'auto')).toEqual([]);
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	await recordFrames(page);
	await page.goForward();
	await title(page, 'Next');
	await settleFrames(page);
	const forward = (await recordedFrames(page)).filter((frame) => frame.title === 'Next');
	expect(forward.length).toBeGreaterThan(0);
	expect(forward.filter((frame) => frame.shown !== 'manual')).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a full reload starts again from the served value', async () => {
	const { page, errors } = await open('/');
	await page.click('[data-manual]');
	await page.click('[data-go-next]');
	await title(page, 'Next');
	expect(await shown(page)).toBe('manual');
	await page.reload();
	await page.waitForLoadState('networkidle');
	expect(await shown(page)).toBe('cli');
	await page.click('[data-go-home]');
	await title(page, 'Home');
	expect(await shown(page)).toBe('cli');
	expect(errors).toEqual([]);
	await page.close();
});

test('a server request never sees a value another request or a browser wrote', async () => {
	const { page } = await open('/');
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	const responses = await Promise.all(
		['/', '/next', '/_markless/fragment/next', '/_markless/fragment/'].map(async (path) =>
			(await fetch(`${origin()}${path}`)).text(),
		),
	);
	for (const html of responses) {
		expect(html).toMatch(/data-shown[^>]*>cli</);
		expect(html).not.toMatch(/data-shown[^>]*>manual</);
	}
	await page.close();
});

test('an async computed that reads the instance re-derives from the live value after a navigation', async () => {
	const { page, errors } = await open('/');
	expect(await (await fetch(`${origin()}/async`)).text()).toMatch(
		/data-label[^>]*>label cli</,
	);
	await page.click('[data-manual]');
	await expect.poll(() => shown(page)).toBe('manual');
	await page.click('[data-go-async]');
	await title(page, 'Async');
	expect(await shown(page)).toBe('manual');
	await expect
		.poll(() => page.evaluate(() => document.querySelector('[data-label]')?.textContent))
		.toBe('label manual');
	await page.click('[data-auto]');
	await expect
		.poll(() => page.evaluate(() => document.querySelector('[data-label]')?.textContent))
		.toBe('label auto');
	expect(errors).toEqual([]);
	await page.close();
});

describe.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('a write that lands after the visitor moved on (%s)', (_name, type) => {
	let engine: Browser | undefined;
	beforeAll(async () => {
		engine = await launchBrowser(type);
	});
	afterAll(async () => {
		await engine?.close();
	});

	const openTally = async () => {
		const page = await engine!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const held = Promise.withResolvers<void>();
		await page.route('**/late-answer', async (route) => {
			await held.promise;
			await route.fulfill({ body: 'saved' });
		});
		await page.goto(`${origin()}/tally`);
		await page.waitForLoadState('networkidle');
		const land = async () => {
			held.resolve();
			await expect.poll(() => page.evaluate(() => document.documentElement.dataset.landed)).toBe('yes');
		};
		return { page, errors, land };
	};
	const count = (page: Page) =>
		page.evaluate(() => document.querySelector('[data-count]')?.textContent);
	const go = async (page: Page, link: string, name: string) => {
		await page.click(link);
		await title(page, name);
	};

	test('the first write of the visit shows on the next page and on the way back', async () => {
		const { page, errors, land } = await openTally();
		await page.click('[data-set-late]');
		await go(page, '[data-go-other]', 'TallyNext');
		expect(await count(page)).toBe('0');
		await land();
		await expect.poll(() => count(page)).toBe('5');
		await go(page, '[data-go-other]', 'Tally');
		expect(await count(page)).toBe('5');
		expect(errors).toEqual([]);
		await page.close();
	});

	test('it adds to what the next page wrote meanwhile, and the next page adds to it', async () => {
		const { page, errors, land } = await openTally();
		await page.click('[data-add]');
		await expect.poll(() => count(page)).toBe('1');
		await page.click('[data-add-late]');
		await go(page, '[data-go-other]', 'TallyNext');
		await expect.poll(() => count(page)).toBe('1');
		await page.click('[data-add]');
		await expect.poll(() => count(page)).toBe('2');
		await land();
		await expect.poll(() => count(page)).toBe('3');
		await page.click('[data-add]');
		await expect.poll(() => count(page)).toBe('4');
		expect(errors).toEqual([]);
		await page.close();
	});

	test('it waits on a page that never reads it for the next page that does', async () => {
		const { page, errors, land } = await openTally();
		await page.click('[data-set-late]');
		await go(page, '[data-go-empty]', 'Empty');
		await land();
		await go(page, '[data-go-other]', 'TallyNext');
		await expect.poll(() => count(page)).toBe('5');
		expect(errors).toEqual([]);
		await page.close();
	});

	test('two pages later it still shows', async () => {
		const { page, errors, land } = await openTally();
		await page.click('[data-add]');
		await expect.poll(() => count(page)).toBe('1');
		await page.click('[data-add-late]');
		await go(page, '[data-go-other]', 'TallyNext');
		await go(page, '[data-go-other]', 'Tally');
		await expect.poll(() => count(page)).toBe('1');
		await land();
		await expect.poll(() => count(page)).toBe('2');
		expect(errors).toEqual([]);
		await page.close();
	});
});

describe('an app-scoped shared() whose factory calls an imported function on an imported const, used by its own module and by a page', () => {
	const picks = (page: Page) =>
		page.evaluate(() => [document.querySelector('[data-v]')?.textContent, document.querySelector('[data-page]')?.textContent]);

	const openPicks = async (path: string) => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.goto(`${origin()}${path}`);
		return { page, errors };
	};

	test('the server renders the factory value in both modules', async () => {
		const response = await fetch(`${origin()}/picked`);
		expect(response.status).toBe(200);
		const html = await response.text();
		expect(html).toMatch(/data-v[^>]*>50</);
		expect(html).toMatch(/data-page[^>]*>50</);
	});

	test('the resumed page writes the shared state from either module', async () => {
		const { page, errors } = await openPicks('/picked');
		await page.click('[data-bump]');
		await expect.poll(() => picks(page)).toEqual(['52', '52']);
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a client navigation renders the page in the browser with the factory value', async () => {
		const { page, errors } = await openPicks('/picked-other');
		await page.click('[data-home]');
		await expect.poll(() => picks(page)).toEqual(['50', '50']);
		await page.click('[data-bump]');
		await expect.poll(() => picks(page)).toEqual(['52', '52']);
		expect(errors).toEqual([]);
		await page.close();
	});
});
