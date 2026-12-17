import { expect, test } from 'vitest';
import { ANSWERS_PATH_PREFIX, heard } from '../src/changes.ts';
import {
	answersAsk,
	createSharedRuns,
	differingAnswers,
	digestAnswers,
	sharedKeepMs,
	type SharedRun,
} from '../src/vite/runtime/shared-answers.ts';

const held = (pairs: Array<[string, string]>) => btoa(JSON.stringify(pairs)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const shared = (keepMs: number): SharedRun => ({ kind: 'shared', answers: [], pageHeaders: new Headers(), keepMs });
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test('an answers address names the version, the digests the page holds, and the page with its own query', () => {
	const asked = answersAsk(new URL(`http://app.test${ANSWERS_PATH_PREFIX}/3fa1c2d0/${held([['c1:found', 'abc']])}/jobs/5?tab=notes`));
	expect(asked?.version).toBe('3fa1c2d0');
	expect(asked?.held).toEqual({ 'c1:found': 'abc' });
	expect(asked?.page.pathname).toBe('/jobs/5');
	expect(asked?.page.search).toBe('?tab=notes');
	const bare = answersAsk(new URL(`http://app.test${ANSWERS_PATH_PREFIX}/-/-/`));
	expect(bare).toMatchObject({ version: '', held: {} });
	expect(bare?.page.pathname).toBe('/');
	expect(answersAsk(new URL(`http://app.test${ANSWERS_PATH_PREFIX}/3fa1c2d0`))).toBeUndefined();
	expect(answersAsk(new URL('http://app.test/jobs/5'))).toBeUndefined();
	expect(answersAsk(new URL(`http://app.test${ANSWERS_PATH_PREFIX}/v/not-base64!/x`))?.held).toEqual({});
});

test('only the values whose digest differs from what the page holds are sent, and none means nothing to send', () => {
	const answers = digestAnswers([
		{ graphNodeId: 'a', snapshot: { status: 'fulfilled', value: 1 } as never },
		{ graphNodeId: 'b', snapshot: { status: 'fulfilled', value: 2 } as never },
	]);
	const all = Object.fromEntries(answers.map((answer) => [answer.graphNodeId, answer.digest]));
	expect(differingAnswers(answers, all)).toBeUndefined();
	const body = JSON.parse(differingAnswers(answers, { a: all.a! })!) as { held: object; values: Array<{ graphNodeId: string }> };
	expect(body.values.map((value) => value.graphNodeId)).toEqual(['b']);
	expect(body.held).toEqual({ b: all.b });
});

test('a page shares its answers only when its own cache-control says public, and keeps them as long as it says', () => {
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, s-maxage=60' }))).toBe(60_000);
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, max-age=5' }))).toBe(5000);
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, max-age=5, s-maxage=30' }))).toBe(30_000);
	expect(sharedKeepMs(new Headers({ 'cache-control': 'Public' }))).toBe(0);
	expect(sharedKeepMs(new Headers())).toBeUndefined();
	expect(sharedKeepMs(new Headers({ 'cache-control': 's-maxage=60' }))).toBeUndefined();
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, private' }))).toBeUndefined();
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, no-store' }))).toBeUndefined();
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, s-maxage=60', 'set-cookie': 'a=1' }))).toBeUndefined();
	// One run is keyed by address alone, so a page that varies on a request header answers each viewer as itself.
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, s-maxage=60', vary: 'x-user' }))).toBeUndefined();
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, s-maxage=60', vary: '*' }))).toBeUndefined();
	expect(sharedKeepMs(new Headers({ 'cache-control': 'public, s-maxage=60', vary: 'Accept-Encoding' }))).toBe(60_000);
});

test('asks that arrive while a run is going wait for it, and asks after it take its answers while it is kept', async () => {
	const runs = createSharedRuns();
	let started = 0;
	let finish!: (run: SharedRun) => void;
	const start = () => ((started += 1), new Promise<SharedRun>((resolve) => (finish = resolve)));
	const taken = Array.from({ length: 1000 }, () => runs.take('v1\n/board', start));
	expect(started).toBe(1);
	expect(taken.filter((take) => take.mine)).toHaveLength(1);
	finish(shared(60_000));
	const settled = await Promise.all(taken.map((take) => take.run));
	expect(new Set(settled).size).toBe(1);
	expect(runs.take('v1\n/board', start).mine).toBe(false);
	expect(runs.take('v2\n/board', start).mine).toBe(true);
	expect(runs.take('v1\n/other', start).mine).toBe(true);
});

test('a run whose page keeps nothing is shared only while it runs', async () => {
	const runs = createSharedRuns();
	const first = runs.take('v1\n/now', async () => shared(0));
	expect(runs.take('v1\n/now', async () => shared(0)).mine).toBe(false);
	await first.run;
	expect(runs.take('v1\n/now', async () => shared(0)).mine).toBe(true);
});

test('a run made before this process signalled a change is not used after it', async () => {
	const runs = createSharedRuns();
	await runs.take('v1\n/board', async () => shared(60_000)).run;
	heard({});
	await tick(300);
	expect(runs.take('v1\n/board', async () => shared(60_000)).mine).toBe(true);
});

test('a run that failed is not kept', async () => {
	const runs = createSharedRuns();
	await expect(runs.take('v1\n/broken', () => Promise.reject(new Error('down'))).run).rejects.toThrow('down');
	expect(runs.take('v1\n/broken', async () => shared(60_000)).mine).toBe(true);
});
