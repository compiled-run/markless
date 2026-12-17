import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
	ANSWERS_NONE,
	ANSWERS_PARAM,
	CHANGES_META_NAME,
	CHANGES_PATH,
	type ChangesSignal,
	type ChangesStamp,
	versionSeconds,
} from '@markless/web/fns/changes-protocol';
import { blindToken } from '../../src/data-names.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// After a write, a page asks again only when the write touched data the page read: its data sources report names while
// the request runs, the page holds an opaque token per name, and the signal names what the write touched in tokens only
// a page holding one can recognise. Two unrelated stores here: typed SQL files whose tool reports keyed names, and an
// in-memory store the build names from its module.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let built: BuiltServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-changes-narrowing-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/changes-narrowing-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['bundler', 'core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	// Until a process has shown a loaded value nothing records, so an app that never shows one does no extra work.
	await fetch(`${built.origin}/profile`);
}, 240_000);

afterAll(async () => {
	await built?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

type Page = {
	readonly path: string;
	readonly cookie?: string;
	stamp: ChangesStamp;
	version: string | undefined;
};

async function open(path: string, cookie?: string): Promise<Page> {
	const html = await (
		await fetch(`${built!.origin}${path}`, {
			headers: cookie ? { cookie } : {},
			redirect: 'manual',
		})
	).text();
	const content = new RegExp(`<meta name="${CHANGES_META_NAME}" content="([^"]*)"`).exec(
		html,
	)?.[1];
	expect(content, `${path} carries a changes stamp`).toBeDefined();
	const stamp = JSON.parse(
		content!.replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
	) as ChangesStamp;
	return { path, ...(cookie && { cookie }), stamp, version: stamp.v };
}

/** One signal connection that collects every signal after its first. */
function listen(): Promise<{ readonly signals: ChangesSignal[]; close(): void }> {
	return new Promise((done, fail) => {
		const signals: ChangesSignal[] = [];
		let first = true;
		let buffer = '';
		const req = request(
			`${built!.origin}${CHANGES_PATH}?viewer=narrowing`,
			{ headers: { accept: 'text/event-stream' } },
			(response) => {
				response.on('data', (chunk: Buffer) => {
					buffer += chunk.toString();
					let cut: number;
					while ((cut = buffer.indexOf('\n\n')) >= 0) {
						const data = buffer
							.slice(0, cut)
							.split('\n')
							.find((line) => line.startsWith('data: '))
							?.slice(6);
						buffer = buffer.slice(cut + 2);
						if (!data) continue;
						if (first) first = false;
						else signals.push(JSON.parse(data) as ChangesSignal);
					}
				});
				done({ signals, close: () => req.destroy() });
			},
		);
		req.on('error', fail);
		req.end();
	});
}

/** What the page's opener decides on a signal: true when it must ask again. */
async function mustAsk(page: Page, signal: ChangesSignal): Promise<boolean> {
	if (!signal.t || !page.stamp.t || signal.k !== page.stamp.k || !(versionSeconds(signal.p) <= versionSeconds(page.version)))
		return true;
	for (const token of page.stamp.t)
		if (signal.t.includes(await blindToken(signal.s!, token))) return true;
	return false;
}

/** The address the opener asks at: the page itself, with the version it heard and the digests it holds, sorted. */
function answersAddress(page: string, held: Readonly<Record<string, string>> = {}, version = ANSWERS_NONE): string {
	const names = Object.keys(held).sort();
	const digests = names.length
		? btoa(JSON.stringify(names.map((name) => [name, held[name]])))
				.replace(/\+/g, '-')
				.replace(/\//g, '_')
				.replace(/=+$/, '')
		: ANSWERS_NONE;
	return `${page}${page.includes('?') ? '&' : '?'}${ANSWERS_PARAM}=${version}.${digests}`;
}

/** The page's own ask, as the opener sends it; the page then holds what the answer says. */
async function ask(page: Page) {
	const response = await fetch(`${built!.origin}${answersAddress(page.path, page.stamp.held)}`, {
		headers: {
			'sec-fetch-site': 'same-origin',
			...(page.cookie && { cookie: page.cookie }),
		},
		redirect: 'manual',
	});
	const body =
		response.status === 200
			? ((await response.json()) as ChangesStamp & { values?: unknown[] })
			: undefined;
	if (body) page.stamp = { ...body, held: { ...page.stamp.held, ...body.held } };
	return { status: response.status, values: body?.values ?? [] };
}

const post = (path: string, cookie?: string) =>
	fetch(`${built!.origin}${path}`, { method: 'POST', headers: cookie ? { cookie } : {} });

const settle = () => new Promise((done) => setTimeout(done, 400));

/**
 * Runs a write with every page listening and checks the narrowing against the truth: a page the signal lets keep what it
 * shows really holds every current answer, and one it makes ask is reported back. Each page then stands at the new version.
 */
async function write(path: string, pages: readonly Page[], cookie?: string): Promise<Page[]> {
	const connection = await listen();
	await settle();
	expect((await post(path, cookie)).status).toBeLessThan(400);
	await settle();
	connection.close();
	expect(connection.signals).toHaveLength(1);
	const signal = connection.signals[0]!;
	const asked: Page[] = [];
	for (const page of pages) {
		const asks = await mustAsk(page, signal);
		page.version = signal.v;
		const answer = await ask(page);
		if (asks) asked.push(page);
		else
			expect(
				answer.values,
				`${page.path} was spared a write that changed what it shows`,
			).toEqual([]);
	}
	return asked;
}

test('a payment on one job makes only that job’s pages ask, for every signed-in viewer', async () => {
	const job4 = await open('/jobs/4', 'session=s1');
	const job5 = await open('/jobs/5', 'session=s2');
	const job5Again = await open('/jobs/5', 'session=s3');
	expect(job5.stamp.t?.length).toBeGreaterThan(0);
	expect(await write('/api/jobs/4/pay', [job4, job5, job5Again])).toEqual([job4]);
	expect(await write('/api/jobs/5/pay', [job4, job5, job5Again])).toEqual([job5, job5Again]);
	expect(await write('/api/jobs/5/rename', [job4, job5, job5Again])).toEqual([job5, job5Again]);
});

test('a write to in-process state asks every page that can read in-process state, and no page that reads only SQL', async () => {
	const job = await open('/jobs/5', 'session=s4');
	const boardA = await open('/boards/a');
	const boardB = await open('/boards/b');
	const profile = await open('/profile');
	// In-process state has no names finer than "state": a module may keep objects another module's state handed it.
	expect(await write('/api/boards/b/cards', [job, boardA, boardB, profile])).toEqual([
		boardA,
		boardB,
		profile,
	]);
	expect(await write('/api/profile', [job, boardA, boardB, profile])).toEqual([
		boardA,
		boardB,
		profile,
	]);
	expect(await write('/api/jobs/5/pay', [job, boardA, boardB, profile])).toEqual([job]);
});

test('a POST that changes nothing, from an anonymous caller that is not a browser, makes no open page ask again', async () => {
	const connection = await listen();
	await settle();
	// No cookie, no origin, no fetch metadata: a script, from anywhere.
	expect((await post('/api/noop')).status).toBe(200);
	await settle();
	connection.close();
	expect(connection.signals).toEqual([]);
});

test('what middleware reads counts: ending one session asks only that viewer’s pages, which are then refused', async () => {
	const mine = await open('/jobs/5', 'session=s7');
	const theirs = await open('/jobs/5', 'session=s8');
	const asked = await write('/api/logout', [mine, theirs], 'session=s7');
	expect(asked).toEqual([mine]);
	expect((await ask(mine)).status).toBe(302);
});

test('a page knows its data only as opaque tokens, and a signal shows each token differently every time', async () => {
	const html = await (
		await fetch(`${built!.origin}/jobs/5`, { headers: { cookie: 'session=s9' } })
	).text();
	expect(html).not.toMatch(/ledger|job_id|sessions\||state:/);
	const first = await listen();
	await settle();
	await post('/api/jobs/4/pay');
	await settle();
	await post('/api/jobs/4/pay');
	await settle();
	first.close();
	const [one, two] = first.signals;
	expect(one!.t!.length).toBeGreaterThanOrEqual(4);
	expect(one!.t!.some((token) => two!.t!.includes(token))).toBe(false);
	expect(JSON.stringify(first.signals)).not.toMatch(/ledger|job|state:/);
});

test('in a browser, a page skips a write to another job without a request, and shows a write to its own', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext();
		await context.addCookies([{ name: 'session', value: 's20', url: built!.origin }]);
		const page = await context.newPage();
		const asks: string[] = [];
		page.on('request', (sent) => {
			if (new URL(sent.url()).searchParams.has(ANSWERS_PARAM)) asks.push(sent.url());
		});
		const connected = page.waitForRequest(
			(sent) => new URL(sent.url()).pathname === CHANGES_PATH,
		);
		await page.goto(`${built!.origin}/jobs/5`);
		await connected;
		const shown = () => page.locator('[data-job]').textContent();
		const before = await shown();
		await settle();
		await post('/api/jobs/4/pay');
		await new Promise((done) => setTimeout(done, 1_000));
		expect(asks).toEqual([]);
		expect(await shown()).toBe(before);
		await post('/api/jobs/5/pay');
		await expect.poll(shown, { timeout: 5_000 }).not.toBe(before);
		expect(asks).toHaveLength(1);
		// Awake, the page may run a value on inputs the server never answered for, so it asks at every signal.
		await post('/api/jobs/4/pay');
		await expect.poll(() => asks.length, { timeout: 5_000 }).toBe(2);
	} finally {
		await browser.close();
	}
});

test('the build lists what it proved of each page and write, and nothing for a page that shows no loaded value', async () => {
	const server = await readFile(join(root, '.output/server/index.mjs'), 'utf8').catch(() => '');
	expect(server).not.toContain('__MARKLESS_ROUTER_DATA_FACTS__"');
	const help = await (await fetch(`${built!.origin}/help`)).text();
	expect(help).not.toContain(CHANGES_META_NAME);
});
