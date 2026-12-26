import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'pathe';
import { rolldown } from 'rolldown';
import { afterAll, afterEach, expect, test } from 'vitest';
import {
	clearCompileCache,
	compileTsrxModule,
	useCompileRunner,
	usePersistentCompileStore,
} from '@markless/compiler';
import { DEVICE_TARGET_FACTS } from '@markless/compiler/native';
import {
	compileStoreEntry,
	compilerFingerprint,
	createPersistentCompileCache,
} from '../src/compile-store.ts';
import {
	anotherWorkerPays,
	everyWorkerPays,
	compileWorkerPids,
	createCompileWorkerPool,
	retireCompileWorkers,
} from '../src/build-workers.ts';
import { marklessClient } from '../src/rolldown.ts';

const scratch = mkdtempSync(join(tmpdir(), 'markless-build-workers-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
afterEach(() => {
	useCompileRunner(undefined);
	usePersistentCompileStore(undefined);
	clearCompileCache();
});

const counter = (name: string) =>
	[
		"import { state } from '@markless/core';",
		`export default function ${name}() @{`,
		'\tlet count = state(0);',
		'\t<button onClick={() => count++}>{count}</button>',
		'}',
	].join('\n');
const input = (name: string) => ({
	filename: `/app/${name}.tsrx`,
	moduleId: `${name}.tsrx`,
	source: counter(name),
	symbols: [],
});

async function onlinePool(options: Parameters<typeof createCompileWorkerPool>[0]) {
	const pool = createCompileWorkerPool(options);
	// The first request boots a worker; until one is online a compile is handed back to this thread, answered with nothing.
	void pool.run(input('Boot'), 'boot');
	// How long a boot takes depends on the machine; the test's own timeout ends one that never comes.
	for (let turn = 0; ; turn++) {
		if (await pool.run(input('Probe'), `probe-${turn}`)) return pool;
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

test('a compile on a worker thread equals the same compile on this thread', async () => {
	const names = ['Alpha', 'Beta', 'Gamma', 'Delta'];
	const here = await Promise.all(names.map((name) => compileTsrxModule(input(name))));
	clearCompileCache();
	const pool = await onlinePool({ size: 2 });
	let ran = 0;
	useCompileRunner((compileInput, key) => {
		ran++;
		return pool.run(compileInput, key);
	});
	const elsewhere = await Promise.all(names.map((name) => compileTsrxModule(input(name))));
	await pool.close();
	expect(ran).toBe(names.length);
	expect(elsewhere).toEqual(here);
});

test('a worker writes the result to the store, and a later build reads it back', async () => {
	const directory = join(scratch, 'store');
	const fingerprint = compilerFingerprint();
	const cache = createPersistentCompileCache({ directory, fingerprint });
	usePersistentCompileStore(cache);
	const pool = await onlinePool({ size: 1, store: { cache, directory, fingerprint } });
	useCompileRunner(pool.run);
	const compiled = await compileTsrxModule(input('Stored'));
	await pool.close();
	await cache.flush();
	useCompileRunner(undefined);
	expect(
		readdirSync(directory, { recursive: true }).some((name) => String(name).endsWith('.bin')),
	).toBe(true);

	clearCompileCache();
	const later = createPersistentCompileCache({ directory, fingerprint });
	usePersistentCompileStore(later);
	expect(await compileTsrxModule(input('Stored'))).toEqual(compiled);
});

test('closing a pool waits for compiles it handed a worker but nobody awaited', async () => {
	const directory = join(scratch, 'unawaited');
	const fingerprint = compilerFingerprint();
	const cache = createPersistentCompileCache({ directory, fingerprint });
	await (await onlinePool({ size: 1 })).close();
	const pool = createCompileWorkerPool({ size: 1, store: { cache, directory, fingerprint } });
	const names = ['Left', 'Right', 'Up', 'Down'];
	for (const name of names) void pool.run(input(name), name);
	await pool.close();
	const written = readdirSync(directory, { recursive: true }).filter((name) =>
		String(name).endsWith('.bin'),
	);
	for (const name of names)
		expect(written).toContain(
			relative(
				directory,
				compileStoreEntry(directory, fingerprint, input(name).source, name).path,
			),
		);
});

test('a compile a runner hands back is compiled here, once', async () => {
	const here = await compileTsrxModule(input('HandedBack'));
	clearCompileCache();
	let asked = 0;
	useCompileRunner(() => {
		asked++;
		return Promise.resolve(undefined);
	});
	const [left, right] = await Promise.all([
		compileTsrxModule(input('HandedBack')),
		compileTsrxModule(input('HandedBack')),
	]);
	expect(asked).toBe(1);
	expect(right).toBe(left);
	expect(left).toEqual(here);
});

// An unguarded device use is refused only when the compile has the device facts, so the answer shows they arrived.
const deviceUse = [
	"import { computed } from '@markless/core';",
	"import { location } from '@markless/device';",
	'export default function App() @{',
	'\tconst here = computed(async () => location.current());',
	'\t<main>',
	'\t\t@try {',
	'\t\t\t<p>{here.latitude}</p>',
	'\t\t} @pending {',
	'\t\t\t<p>Locating</p>',
	'\t\t}',
	'\t</main>',
	'}',
].join('\n');

test('a compile with the device facts runs on a worker, and the facts apply there', async () => {
	const deviceInput = {
		filename: '/app/App.tsrx',
		moduleId: 'App.tsrx',
		source: deviceUse,
		symbols: [],
		deviceTargetFacts: DEVICE_TARGET_FACTS,
	};
	const here = await compileTsrxModule(deviceInput);
	expect(here.semanticGraph.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
		'MARKLESS_DEVICE_WEB_ABSENT',
	);
	clearCompileCache();
	const pool = await onlinePool({ size: 1 });
	const elsewhere = await pool.run(deviceInput, 'device');
	await pool.close();
	expect(elsewhere).toEqual(here);
});

test("a web build's compiles all run on the workers", async () => {
	const directory = realpathSync(mkdtempSync(join(scratch, 'web-build-')));
	writeFileSync(join(directory, 'Counter.tsrx'), counter('Counter'));
	writeFileSync(join(directory, 'entry.js'), "export { default } from './Counter.tsrx';\n");
	const pool = await onlinePool({ size: 1 });
	const answers: Promise<unknown>[] = [];
	useCompileRunner((compileInput, key) => {
		const answer = pool.run(compileInput, key);
		if (answer) answers.push(answer);
		return answer;
	});
	const build = await rolldown({
		input: join(directory, 'entry.js'),
		external: [/^@markless\//],
		plugins: [marklessClient({ rootDir: directory })],
	});
	try {
		await build.generate({ format: 'es' });
	} finally {
		await build.close();
	}
	await pool.close();
	expect(answers.length).toBeGreaterThan(0);
	expect((await Promise.all(answers)).filter((answer) => answer === undefined)).toEqual([]);
});

test('jobs queued behind one that cannot be sent still reach a worker or come back', async () => {
	const pool = await onlinePool({ size: 1 });
	const unsendable = (name: string) =>
		({ ...input(name), unsendable: () => name }) as unknown as ReturnType<typeof input>;
	const sent = pool.run(input('Sent'), 'sent');
	const queued = ['First', 'Second', 'Third'].map((name) => pool.run(unsendable(name), name));
	const queuedAfter = pool.run(input('After'), 'after');
	const [sentResult, ...rest] = await Promise.all([sent, ...queued, queuedAfter]);
	await pool.close();
	expect(sentResult).toEqual(await compileTsrxModule(input('Sent')));
	expect(rest.slice(0, 3)).toEqual([undefined, undefined, undefined]);
	expect(rest[3]).toEqual(await compileTsrxModule(input('After')));
});

const alive = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

async function exited(pids: readonly number[]) {
	for (let turn = 0; turn < 500 && pids.some(alive); turn++)
		await new Promise((resolve) => setTimeout(resolve, 10));
	return pids.filter(alive);
}

// A thread that ran the wasm parser cannot be torn down safely, so compiles run in processes that exit when retired.
test('retired compile processes exit, and a later compile starts new ones', async () => {
	const pool = await onlinePool({ size: 1 });
	const pids = compileWorkerPids();
	expect(pids.length).toBeGreaterThan(0);
	await retireCompileWorkers();
	expect(await exited(pids)).toEqual([]);
	expect(compileWorkerPids()).toEqual([]);
	const here = await compileTsrxModule(input('After'));
	clearCompileCache();
	const again = await onlinePool({ size: 1 });
	useCompileRunner(again.run);
	expect(await compileTsrxModule(input('After'))).toEqual(here);
	expect(compileWorkerPids().some((pid) => !pids.includes(pid))).toBe(true);
	await pool.close();
	await again.close();
	await retireCompileWorkers();
});

test('a build retires its compile processes once its module graph is built', async () => {
	const directory = realpathSync(mkdtempSync(join(scratch, 'graph-')));
	writeFileSync(join(directory, 'Counter.tsrx'), counter('Counter'));
	writeFileSync(join(directory, 'entry.js'), "export { default } from './Counter.tsrx';\n");
	const pool = await onlinePool({ size: 1 });
	useCompileRunner(pool.run);
	const pids = compileWorkerPids();
	expect(pids.length).toBeGreaterThan(0);
	const build = await rolldown({
		input: join(directory, 'entry.js'),
		external: [/^@markless\//],
		plugins: [marklessClient({ rootDir: directory })],
	});
	try {
		await build.generate({ format: 'es' });
	} finally {
		await build.close();
	}
	await pool.close();
	expect(await exited(pids)).toEqual([]);
});

test('a compile process retired while it boots exits, and starts no other', async () => {
	const pool = createCompileWorkerPool({ size: 2 });
	pool.run(input('Booting'), 'booting');
	const pids = compileWorkerPids();
	expect(pids.length).toBe(1);
	await retireCompileWorkers();
	expect(await exited(pids)).toEqual([]);
	expect(compileWorkerPids()).toEqual([]);
	await pool.close();
});

test('retiring returns once the compile processes have exited, their store writes done', async () => {
	const directory = join(scratch, 'retire-writes');
	const fingerprint = compilerFingerprint();
	const cache = createPersistentCompileCache({ directory, fingerprint });
	const pool = await onlinePool({ size: 1, store: { cache, directory, fingerprint } });
	const pids = compileWorkerPids();
	void pool.run(input('Retired'), 'retired');
	await retireCompileWorkers();
	expect(pids.filter(alive)).toEqual([]);
	expect(
		readdirSync(directory, { recursive: true }).some((name) => String(name).endsWith('.bin')),
	).toBe(true);
	await pool.close();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('a build that never queues more compiles than its online workers take starts one process', async () => {
	await retireCompileWorkers();
	const pool = await onlinePool({ size: 4 });
	for (const name of ['One', 'Two', 'Three', 'Four', 'Five', 'Six'])
		expect(await pool.run(input(name), name)).toBeDefined();
	await sleep(300);
	expect(compileWorkerPids()).toHaveLength(1);
	await pool.close();
	await retireCompileWorkers();
});

test('a module graph that keeps compiles waiting grows the pool to its full size, and no further', async () => {
	await retireCompileWorkers();
	// A process's compile pool is as large as the largest size any build in it asked for.
	const size = 4;
	const pool = await onlinePool({ size });
	const runs: Promise<unknown>[] = [];
	let answers = 0;
	const queueMany = () => {
		for (let count = 0; count < 5000; count++) {
			const name = `Graph${runs.length}`;
			runs.push(Promise.resolve(pool.run(input(name), name)).then(() => answers++));
		}
	};
	// The pool decides at each answer, from the work still queued, so the queue is never let run out.
	const nextAnswers = async (count: number) => {
		const until = answers + count;
		while (answers < until) {
			if (runs.length - answers < 2500) queueMany();
			expect(compileWorkerPids().length).toBeLessThanOrEqual(size);
			await new Promise((resolve) => setImmediate(resolve));
		}
	};
	while (compileWorkerPids().length < size) await nextAnswers(1);
	await nextAnswers(200);
	expect(compileWorkerPids()).toHaveLength(size);
	// With its processes gone the pool hands back the compiles still queued, which nothing here needs.
	for (const pid of compileWorkerPids()) process.kill(pid);
	await Promise.all(runs);
	await pool.close();
	await retireCompileWorkers();
	// Only ends a pool that never fills: four start-ups pass the usual 5 s on a loaded machine.
}, 60_000);

test('another worker starts only when each worker has clearly more waiting than a start-up', () => {
	const startUp = 100;
	const endsAt = (work: number, workers: number) => work / workers;
	const pays = (waitingMs: number, workers: number, idleShare = 1, idleLostMs = 0) =>
		anotherWorkerPays({ waitingMs, startUpMs: startUp, workers, idleShare, idleLostMs });
	for (const workers of [1, 2, 6]) {
		const clearly = 2 * startUp * workers;
		expect(pays(0, workers)).toBe(false);
		expect(pays(clearly, workers)).toBe(false);
		expect(pays(clearly + 1, workers)).toBe(true);
		expect(pays(clearly * 10, workers, 0.05)).toBe(false);
		expect(pays(clearly * 10, workers, 0.2)).toBe(true);
		expect(pays(clearly * 1000, workers, 0)).toBe(false);
		// A short queue that keeps refilling: the idle time already lost says what the queue does not.
		expect(pays(startUp / 2, workers, 0.2, startUp)).toBe(false);
		expect(pays(startUp / 2, workers, 0.2, 2 * startUp)).toBe(true);
		expect(endsAt(clearly + startUp, workers + 1)).toBeLessThan(endsAt(clearly, workers));
	}
});

test('a build with far more work than all workers cost to start may start them all', () => {
	const startUpMs = 180;
	for (const size of [1, 3, 7]) {
		const allStarted = startUpMs * size;
		expect(everyWorkerPays({ workMs: allStarted, startUpMs, size })).toBe(false);
		expect(everyWorkerPays({ workMs: 2 * allStarted, startUpMs, size })).toBe(false);
		expect(everyWorkerPays({ workMs: 2 * allStarted + 1, startUpMs, size })).toBe(true);
	}
});

test('compiles asked for in one burst wait for the first process, and this thread takes some while it boots', async () => {
	await retireCompileWorkers();
	const pool = createCompileWorkerPool({ size: 1 });
	const names = Array.from({ length: 400 }, (_, index) => `Burst${index}`);
	let here = 0;
	useCompileRunner(async (compileInput, key) => {
		const answer = await pool.run(compileInput, key);
		if (!answer) here++;
		return answer;
	});
	await Promise.all(names.map((name) => compileTsrxModule(input(name))));
	expect(here).toBeGreaterThan(0);
	expect(here).toBeLessThan(names.length);
	await pool.close();
	await retireCompileWorkers();
});

test('a chunk thread loads neither the whole compiler nor the code that starts workers', () => {
	const tasks = new URL('../src/build/chunk-tasks.ts', import.meta.url).href;
	const loaded: string[] = JSON.parse(
		execFileSync(
			process.execPath,
			[
				'--input-type=module',
				'--eval',
				`import { registerHooks } from 'node:module';
				const loaded = [];
				registerHooks({ load: (url, context, next) => (loaded.push(url), next(url, context)) });
				await import(${JSON.stringify(tasks)});
				console.log(JSON.stringify(loaded));`,
			],
			{ encoding: 'utf8' },
		),
	);
	const tree = new URL('../../', import.meta.url).href;
	const own = loaded.filter((url) => url.startsWith(tree)).map((url) => url.slice(tree.length));
	expect(own).toContain('bundler/src/build/chunk-tasks.ts');
	expect(own).not.toContain('compiler/src/index.ts');
	expect(own).not.toContain('bundler/src/build-workers.ts');
	expect(own.filter((file) => file.startsWith('serializer/'))).toEqual([]);
});

test('a compile process starts no build workers of its own', async () => {
	await retireCompileWorkers();
	const pool = await onlinePool({ size: 4 });
	const names = Array.from({ length: 200 }, (_, index) => `Nested${index}`);
	await Promise.all(names.map((name) => pool.run(input(name), name)));
	const workers = new Set(compileWorkerPids());
	expect(workers.size).toBeGreaterThan(0);
	const children = execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' })
		.trim()
		.split('\n')
		.map((line) => line.trim().split(/\s+/).map(Number))
		.filter(([, parent]) => workers.has(parent!));
	expect(children).toEqual([]);
	await pool.close();
	await retireCompileWorkers();
});
