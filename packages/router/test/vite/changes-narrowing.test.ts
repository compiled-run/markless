import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	CHANGES_PATH,
	CHECK_HEADER,
	HELD_HEADER,
	ONLY_HEADER,
	type ChangesSignal,
	type ChangesStamp,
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
	if (!signal.t || !page.stamp.t || signal.k !== page.stamp.k || signal.p !== page.version)
		return true;
	for (const token of page.stamp.t)
		if (signal.t.includes(await blindToken(signal.s!, token))) return true;
	return false;
}

/** What the opener asks for on a signal: every value (true), or only the values whose own names the write touched. */
async function valuesToAsk(stamp: ChangesStamp, signal: ChangesSignal): Promise<true | string[]> {
	const { t, k } = stamp;
	if (!signal.t || !t || signal.k !== k) return true;
	const hit = new Set<number>();
	for (const [at, token] of t.entries()) if (signal.t.includes(await blindToken(signal.s!, token))) hit.add(at);
	if (stamp.g?.some((at) => hit.has(at))) return true;
	return Object.keys(stamp.held).filter((id) => stamp.n?.[id]?.some((at) => hit.has(at)) ?? true);
}

/** An ask for only some of a page's values, as the opener sends one. */
async function askFor(page: Page, ids: readonly string[], headers: Record<string, string> = {}) {
	const response = await fetch(`${built!.origin}${ANSWERS_PATH_PREFIX}${page.path}`, {
		headers: {
			'sec-fetch-site': 'same-origin',
			[HELD_HEADER]: JSON.stringify(Object.fromEntries(ids.map((id) => [id, page.stamp.held[id] ?? '']))),
			[ONLY_HEADER]: '1',
			...(page.cookie && { cookie: page.cookie }),
			...headers,
		},
	});
	return (await response.json()) as ChangesStamp & { values?: Array<{ graphNodeId: string }> };
}

/** One write, heard on a connection of its own: the signal it sent. */
async function signalOf(path: string): Promise<ChangesSignal> {
	const connection = await listen();
	await settle();
	expect((await post(path)).status).toBeLessThan(400);
	await settle();
	connection.close();
	expect(connection.signals).toHaveLength(1);
	return connection.signals[0]!;
}

/** The page's own ask, as the opener sends it; the page then holds what the answer says. */
async function ask(page: Page) {
	const response = await fetch(`${built!.origin}${ANSWERS_PATH_PREFIX}${page.path}`, {
		headers: {
			'sec-fetch-site': 'same-origin',
			[HELD_HEADER]: JSON.stringify(page.stamp.held),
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

test('a write asks only for the values that read what it touched, and the answer carries only those', async () => {
	const desk = await open('/desk/5', 'session=s30');
	const ids = Object.keys(desk.stamp.held);
	const tally = ids.find((id) => id.endsWith('entries'))!;
	const job = ids.find((id) => id.endsWith(':job'))!;
	const headline = ids.find((id) => id.endsWith(':headline'))!;
	expect([tally, job, headline].every(Boolean), ids.join(' ')).toBe(true);
	// A payment on another job changes only the count every desk shows: the page asks for that one value.
	expect(await valuesToAsk(desk.stamp, await signalOf('/api/jobs/4/pay'))).toEqual([tally]);
	const counted = await askFor(desk, [tally]);
	expect(counted.values?.map((value) => value.graphNodeId)).toEqual([tally]);
	expect(Object.keys(counted.n ?? {})).toEqual([tally]);
	desk.stamp = { ...desk.stamp, held: { ...desk.stamp.held, ...counted.held } };
	expect((await ask(desk)).values, 'the values the page did not ask for are unchanged').toEqual([]);
	// A value that reads another is asked for with it; one whose own load read the touched data is asked for alone.
	expect(new Set(await valuesToAsk(desk.stamp, await signalOf('/api/jobs/5/rename')))).toEqual(new Set([job, headline]));
	expect(await valuesToAsk(desk.stamp, await signalOf('/api/jobs/5/owner'))).toEqual([headline]);
	const retitled = await askFor(desk, [headline]);
	expect(retitled.values?.map((value) => value.graphNodeId)).toEqual([headline]);
});

test('a value that reads nothing of the visitor runs once per address and signal, whoever asks', async () => {
	const desks = [await open('/desk/5', 'session=s40'), await open('/desk/5', 'session=s41'), await open('/desk/4', 'session=s42')];
	const tally = Object.keys(desks[0]!.stamp.held).find((id) => id.endsWith('entries'))!;
	// One ask after any earlier signal teaches the process which of the desk's values are the same for everyone.
	await askFor(desks[0]!, [tally]);
	await signalOf('/api/jobs/4/pay');
	const runs = async () => ((await (await fetch(`${built!.origin}/api/sql-runs`)).json()) as Record<string, number>)['tally.sql'] ?? 0;
	const before = await runs();
	const answers = [];
	for (const desk of desks) answers.push(await askFor(desk, [tally]));
	expect((await runs()) - before, 'one run per address').toBe(2);
	expect(answers[1]!.values).toEqual(answers[0]!.values);
	expect(answers.every((answer) => answer.n?.[tally]?.length)).toBe(true);
});

test('a write a data tool did not fully describe is caught by the check after a page sleeps through it', async () => {
	const job = await open('/jobs/5', 'session=s31');
	// The tool reports the tip only; the database retitles the job too (a trigger the tool cannot see).
	const tip = await signalOf('/api/jobs/5/tip');
	expect(await valuesToAsk(job.stamp, tip)).toEqual([]);
	job.version = tip.v;
	const checked = await fetch(`${built!.origin}${ANSWERS_PATH_PREFIX}${job.path}`, {
		headers: {
			'sec-fetch-site': 'same-origin',
			cookie: job.cookie!,
			[HELD_HEADER]: JSON.stringify(job.stamp.held),
			[CHECK_HEADER]: `${tip.v} ${tip.v}`,
		},
	});
	const answer = (await checked.json()) as { missed?: string; values?: unknown[] };
	expect(answer.values).toHaveLength(1);
	expect(answer.missed).toMatch(/narrowing missed a change on \/jobs\/5: the value \S*job changed/);
	expect(answer.missed).toContain('api/jobs/[id]/tip.post.ts');
	expect(answer.missed).toContain('jobs|id=5');
});

test('in a browser, a page skips a write to another job, shows a write to its own, and keeps narrowing once awake', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext();
		await context.addCookies([{ name: 'session', value: 's20', url: built!.origin }]);
		const page = await context.newPage();
		const asks: string[] = [];
		// Outside production a page checks every signal it sleeps through with one ask for every value.
		const checks: string[] = [];
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('request', (sent) => {
			if (!new URL(sent.url()).pathname.startsWith(ANSWERS_PATH_PREFIX)) return;
			(sent.headers()[CHECK_HEADER] ? checks : asks).push(sent.url());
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
		await expect.poll(() => checks.length, { timeout: 5_000 }).toBe(1);
		expect(asks).toEqual([]);
		expect(await shown()).toBe(before);
		await post('/api/jobs/5/pay');
		await expect.poll(shown, { timeout: 5_000 }).not.toBe(before);
		expect(asks).toHaveLength(1);
		// Awake, it still asks only when a write touches what it shows.
		for (let round = 0; round < 3; round++) {
			await post('/api/jobs/4/pay');
			await expect.poll(() => checks.length, { timeout: 5_000 }).toBe(2 + round);
		}
		expect(asks).toHaveLength(1);
		const awake = await shown();
		await post('/api/jobs/5/pay');
		await expect.poll(shown, { timeout: 5_000 }).not.toBe(awake);
		expect(asks).toHaveLength(2);
		expect(errors).toEqual([]);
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
