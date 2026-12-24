import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
	BUILD_POOL_ENV,
	startBuildPool,
	type Builder,
	type BuilderAnswer,
	type PoolAnswer,
	type PoolRequest,
} from './support/fixture-build-pool.ts';

type FakeBuilder = { readonly roots: string[]; ended?: 'finished' | 'killed' };
let started: FakeBuilder[];
let answers: Record<string, () => Promise<BuilderAnswer>>;
let stop: () => Promise<void>;

const start = (): Builder => {
	const fake: FakeBuilder = { roots: [] };
	started.push(fake);
	return {
		run({ build }) {
			fake.roots.push(build.root);
			return (answers[build.root] ?? (async () => ({ rssMb: 1_000 })))();
		},
		async end(now) {
			fake.ended ??= now ? 'killed' : 'finished';
		},
	};
};

const pool = () => process.env[BUILD_POOL_ENV]!;
const ask = async (root: string, asked: Partial<PoolRequest> = {}, signal?: AbortSignal): Promise<PoolAnswer> => {
	const request: PoolRequest = { build: { root }, env: { NODE_ENV: 'production' }, cwd: '/repo', ...asked };
	return (await fetch(pool(), { method: 'POST', body: JSON.stringify(request), signal })).json();
};

let outer: string | undefined;
beforeEach(async () => {
	outer = process.env[BUILD_POOL_ENV];
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	started = [];
	answers = {};
	stop = await startBuildPool(start, { idleMs: 1_000, keepBelowMb: 2_000 });
});

afterEach(async () => {
	await stop();
	vi.useRealTimers();
	if (outer !== undefined) process.env[BUILD_POOL_ENV] = outer;
});

test('one process does three builds, and the fourth gets a new one', async () => {
	for (const root of ['a', 'b', 'c', 'd']) expect(await ask(root)).toEqual({});
	expect(started).toEqual([{ roots: ['a', 'b', 'c'], ended: 'finished' }, { roots: ['d'] }]);
});

test('a build with another environment or folder gets a new process, and the waiting one ends', async () => {
	await ask('a');
	await ask('b', { env: { NODE_ENV: 'test' } });
	await ask('c', { env: { NODE_ENV: 'test' }, cwd: '/elsewhere' });
	expect(started).toEqual([{ roots: ['a'], ended: 'finished' }, { roots: ['b'], ended: 'finished' }, { roots: ['c'] }]);
});

test('the vitest worker that asks does not matter', async () => {
	await ask('a', { env: { VITEST_WORKER_ID: '1', VITEST_POOL_ID: '1' } });
	await ask('b', { env: { VITEST_WORKER_ID: '2', VITEST_POOL_ID: '2' } });
	expect(started).toEqual([{ roots: ['a', 'b'] }]);
});

test('a failed build answers with its report and ends its process', async () => {
	answers.bad = async () => ({ failed: { message: 'refused', errors: ['one'] }, rssMb: 1_000 });
	expect(await ask('bad')).toEqual({ failed: { message: 'refused', errors: ['one'] } });
	await ask('a');
	expect(started).toEqual([{ roots: ['bad'], ended: 'finished' }, { roots: ['a'] }]);
});

test('a process that ends without an answer reports what it printed', async () => {
	answers.dies = async () => Promise.reject(new Error('(SIGABRT):\nout of memory'));
	expect(await ask('dies')).toEqual({ crashed: '(SIGABRT):\nout of memory' });
	expect(started[0]!.ended).toBe('killed');
});

test('a process over the memory line does no further build', async () => {
	answers.large = async () => ({ rssMb: 2_000 });
	await ask('large');
	await ask('a');
	expect(started).toEqual([{ roots: ['large'], ended: 'finished' }, { roots: ['a'] }]);
});

test('a waiting process ends after its idle time, or when asked', async () => {
	await ask('a');
	await vi.advanceTimersByTimeAsync(1_000);
	expect(started[0]!.ended).toBe('finished');
	await ask('b');
	await fetch(`${pool()}/end-idle`, { method: 'POST' });
	expect(started[1]!.ended).toBe('finished');
});

test('builds at the same time get a process each', async () => {
	const { promise, resolve } = Promise.withResolvers<BuilderAnswer>();
	answers.slow = () => promise;
	const slow = ask('slow');
	await vi.waitFor(() => expect(started).toHaveLength(1));
	await ask('a');
	resolve({ rssMb: 1_000 });
	await slow;
	expect(started.map(({ roots }) => roots)).toEqual([['slow'], ['a']]);
});

test('a test that gives up on its build takes the process with it', async () => {
	answers.stuck = () => new Promise(() => {});
	const gaveUp = new AbortController();
	const asked = ask('stuck', {}, gaveUp.signal).catch(() => 'gave up');
	await vi.waitFor(() => expect(started).toHaveLength(1));
	gaveUp.abort();
	expect(await asked).toBe('gave up');
	await vi.waitFor(() => expect(started[0]!.ended).toBe('killed'));
});
