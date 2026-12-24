import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { performance, type EventLoopUtilization } from 'node:perf_hooks';
import { deserialize } from 'node:v8';
import { Worker } from 'node:worker_threads';
import type {
	CompileRunner,
	CompileTsrxModuleInput,
	CompileTsrxModuleResult,
} from '@markless/compiler';
import { DEVICE_TARGET_FACTS } from '@markless/compiler/native';
import type { PersistentCompileCache } from './compile-store.ts';
import {
	runChunkTaskInline,
	type ChunkTaskContext,
	type ChunkTaskName,
	type ChunkTaskResult,
} from './build/chunk-tasks.ts';

type CompileStore = { readonly directory: string; readonly fingerprint: string };

type CompileJob = {
	readonly kind: 'compile';
	readonly id: number;
	readonly input: CompileTsrxModuleInput;
	readonly key: string;
	readonly store: CompileStore | undefined;
	readonly resolve: (result: CompileTsrxModuleResult | undefined) => void;
	readonly written: (write: Promise<void>) => void;
};

type ChunkJob = {
	readonly kind: 'chunk';
	readonly id: number;
	readonly task: ChunkTaskName;
	readonly fileName: string;
	readonly code: string;
	readonly context: unknown;
	readonly resolve: (result: never) => void;
	readonly reject: (error: unknown) => void;
};

type Job = CompileJob | ChunkJob;

type WorkerMessage = {
	id: number;
	ready?: true;
	/** What the worker measured: its start-up when ready, the job's own time in an answer. */
	ms?: number;
	failed?: true;
	written?: true;
	bytes?: Uint8Array;
	result?: unknown;
	error?: string;
};

type Handle = {
	send(message: unknown): void;
	ref(): void;
	unref(): void;
	exit(): void;
	/** Stops a worker that is still booting, which has no job and no write to finish. */
	kill(): void;
	readonly exited: Promise<void>;
	readonly pid?: number;
};

type PooledWorker = {
	readonly handle: Handle;
	readonly writes: Map<number, () => void>;
	job: Job | undefined;
	online: boolean;
};

type Cost = { readonly ms: number; readonly size: number };

type Lane = {
	readonly workers: PooledWorker[];
	readonly queue: Job[];
	/** What this build's jobs have cost so far, by kind of job. */
	readonly costs: Map<string, Cost>;
	/** Milliseconds this process's workers of the lane have spent on jobs. */
	worked: number;
	/** What the last worker to start took to load its code. */
	startUp: number;
	/** How long this thread sat idle while jobs waited, of the time they did lately, and in all since the last worker came. */
	idle: {
		readonly ms: number;
		readonly of: number;
		readonly lost: number;
		readonly seen: EventLoopUtilization;
	};
	size: number;
	unavailable: boolean;
	readonly start: () => {
		handle: Handle;
		on: (event: string, listener: (...args: never[]) => void) => void;
	};
};

export type CompileWorkerPool = {
	readonly run: CompileRunner;
	/** Waits for every compile this pool handed a worker, and every result a worker is still writing to this build's store. */
	close(): Promise<void>;
};

let nextId = 0;

function workerUrl(name: 'build-worker'): URL {
	// Source runs as .ts; the packed bundle sits beside its own build-worker.js.
	return new URL(
		import.meta.url.endsWith('.ts') ? `./${name}.ts` : `./${name}.js`,
		import.meta.url,
	);
}

// Compiles run in child processes, which exit once a module graph is built: a process frees the wasm parser's
// memory and its heap by exiting, while tearing down a thread that ran the parser can abort the whole process.
const compiles: Lane = {
	workers: [],
	queue: [],
	costs: new Map(),
	worked: 0,
	startUp: 0,
	idle: { ms: 0, of: 0, lost: 0, seen: performance.eventLoopUtilization() },
	size: 0,
	unavailable: false,
	start() {
		const child = fork(workerUrl('build-worker'), [String(Date.now())], {
			serialization: 'advanced',
			stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
		});
		return {
			handle: {
				send: (message) => child.send(message as never),
				ref: () => {
					child.ref();
					(child.channel as { ref?: () => void } | undefined)?.ref?.();
				},
				unref: () => {
					child.unref();
					(child.channel as { unref?: () => void } | undefined)?.unref?.();
				},
				exit: () => child.send({ kind: 'exit' }),
				kill: () => void child.kill(),
				exited: new Promise((resolve) => child.once('exit', () => resolve())),
				pid: child.pid,
			},
			on: (event, listener) => child.on(event as 'message', listener as never),
		};
	},
};

// Chunk reads (while chunks render) run on threads that never parse with wasm. Idle workers are unreferenced, so
// they never hold the process open.
const chunkReads: Lane = {
	workers: [],
	queue: [],
	costs: new Map(),
	worked: 0,
	startUp: 0,
	idle: { ms: 0, of: 0, lost: 0, seen: performance.eventLoopUtilization() },
	size: 0,
	unavailable: false,
	start() {
		const worker = new Worker(workerUrl('build-worker'), { argv: [String(Date.now())] });
		return {
			handle: {
				send: (message) => worker.postMessage(message),
				ref: () => worker.ref(),
				unref: () => worker.unref(),
				exit: () => void worker.terminate(),
				kill: () => void worker.terminate(),
				exited: new Promise((resolve) => worker.once('exit', () => resolve())),
			},
			on: (event, listener) => worker.on(event as 'message', listener as never),
		};
	},
};

// One worker boots at a time: workers booting together under a CPU profiler deadlocked inside Node's builtin loader.
function addWorker(lane: Lane): void {
	if (lane.unavailable || lane.workers.length >= lane.size) return;
	let started: ReturnType<Lane['start']>;
	try {
		started = lane.start();
	} catch {
		if (!lane.workers.length) {
			lane.unavailable = true;
			for (const queued of lane.queue.splice(0)) giveBack(queued);
		}
		return;
	}
	const entry: PooledWorker = {
		handle: started.handle,
		writes: new Map(),
		job: undefined,
		online: false,
	};
	lane.workers.push(entry);
	entry.handle.unref();
	started.on('message', (message: WorkerMessage) => {
		if (message.ready) {
			if (!lane.workers.includes(entry)) return;
			entry.online = true;
			lane.startUp = message.ms!;
			lane.idle = { ...lane.idle, lost: 0 };
			dispatch(lane);
			grow(lane);
			return;
		}
		if (message.written) {
			entry.writes.get(message.id)?.();
			entry.writes.delete(message.id);
			return;
		}
		const job = entry.job;
		entry.job = undefined;
		if (job && message.ms !== undefined) recordCost(lane, job, message.ms);
		recordIdle(lane);
		if (job?.kind === 'chunk') {
			if (message.error !== undefined) job.reject(new Error(message.error));
			else job.resolve(message.result as never);
		} else if (job && (message.failed || !message.bytes)) job.resolve(undefined);
		else if (job) {
			if (job.store) job.written(new Promise((resolve) => entry.writes.set(job.id, resolve)));
			job.resolve(deserialize(message.bytes!) as CompileTsrxModuleResult);
		}
		dispatch(lane);
		grow(lane);
	});
	// A worker that dies hands its job back to the calling thread and leaves the pool.
	const retire = () => {
		const index = lane.workers.indexOf(entry);
		if (index !== -1) lane.workers.splice(index, 1);
		const job = entry.job;
		entry.job = undefined;
		if (job) giveBack(job);
		// Writes it had not finished are lost, which only costs a recompile next build.
		for (const written of entry.writes.values()) written();
		entry.writes.clear();
		if (index === -1) return;
		if (!lane.workers.some((item) => item.online))
			for (const queued of lane.queue.splice(0)) giveBack(queued);
		dispatch(lane);
	};
	started.on('error', retire);
	started.on('exit', retire);
}

// Each answer weighs a tenth less than the next, so the slow first jobs of a fresh process stop counting soon.
const COST_MEMORY = 0.9;

// The waiting work is a guess from the work done, typically right within half of it, so it has to be twice as large.
const CLEARLY_MORE = 2;

const jobKind = (job: Job): string => (job.kind === 'chunk' ? job.task : job.kind);
const jobSize = (job: Job): number =>
	job.kind === 'chunk' ? job.code.length : job.input.source.length;

function recordCost(lane: Lane, job: Job, ms: number): void {
	lane.worked += ms;
	for (const kind of [jobKind(job), '']) {
		const past = lane.costs.get(kind) ?? { ms: 0, size: 0 };
		lane.costs.set(kind, {
			ms: past.ms * COST_MEMORY + ms,
			size: past.size * COST_MEMORY + jobSize(job),
		});
	}
}

// Called at each answer: jobs still queued then have waited since the last one.
function recordIdle(lane: Lane): void {
	const { ms, of, lost, seen } = lane.idle;
	const now = performance.eventLoopUtilization();
	if (!lane.queue.length) {
		lane.idle = { ms, of, lost, seen: now };
		return;
	}
	const since = performance.eventLoopUtilization(now, seen);
	lane.idle = {
		ms: ms * COST_MEMORY + since.idle,
		of: of * COST_MEMORY + since.idle + since.active,
		lost: lost + since.idle,
		seen: now,
	};
}

/** Milliseconds of work waiting, from what this build's jobs of the same kind cost. */
function waitingWork(lane: Lane, known: Cost): number {
	return lane.queue.reduce((sum, job) => {
		const { ms, size } = lane.costs.get(jobKind(job)) ?? known;
		return sum + (ms / Math.max(size, 1)) * jobSize(job);
	}, 0);
}

/**
 * n workers take W / n to end the queue, and this thread sits idle for its idle share of that. Another worker saves
 * part of that idle time and costs a start-up; a thread that is busy anyway gains nothing from one. The queue names
 * only the modules found so far, so the idle time already lost counts too: more was coming than it showed.
 */
export function anotherWorkerPays(input: {
	readonly waitingMs: number;
	readonly startUpMs: number;
	readonly workers: number;
	/** The part of the time jobs waited in which this thread had nothing to do. */
	readonly idleShare: number;
	readonly idleLostMs: number;
}): boolean {
	const ahead = (input.idleShare * input.waitingMs) / input.workers;
	return input.idleLostMs + ahead > CLEARLY_MORE * input.startUpMs;
}

/** In a build whose work so far clearly exceeds the start-up of every worker allowed, each waiting job may add one. */
export function everyWorkerPays(input: {
	readonly workMs: number;
	readonly startUpMs: number;
	readonly size: number;
}): boolean {
	return input.workMs > CLEARLY_MORE * input.startUpMs * input.size;
}

function grow(lane: Lane): void {
	const { workers, queue, startUp, size, idle, worked } = lane;
	if (!queue.length || workers.length >= size || !workers.every((entry) => entry.online)) return;
	const known = lane.costs.get('');
	if (!known) return;
	const waitingMs = waitingWork(lane, known);
	if (everyWorkerPays({ workMs: worked + waitingMs, startUpMs: startUp, size })) {
		addWorker(lane);
		return;
	}
	if (!idle.of) return;
	const pays = anotherWorkerPays({
		waitingMs,
		startUpMs: startUp,
		workers: workers.length,
		idleShare: idle.ms / idle.of,
		idleLostMs: idle.lost,
	});
	if (pays) addWorker(lane);
}

// The first worker starts with the first job. Until it is online the calling thread takes one waiting job per turn
// of its event loop: booting never idles the build, and the turn between lets the worker's first message in.
function enqueue(lane: Lane, job: Job): void {
	lane.queue.push(job);
	if (!lane.workers.length) addWorker(lane);
	dispatch(lane);
	grow(lane);
	if (lane.queue.length === 1) setImmediate(takeWhileBooting, lane);
}

function takeWhileBooting(lane: Lane): void {
	if (!lane.queue.length || lane.workers.some((entry) => entry.online)) return;
	giveBack(lane.queue.shift()!);
	if (lane.queue.length) setImmediate(takeWhileBooting, lane);
}

function dispatch(lane: Lane): void {
	for (const entry of lane.workers) {
		// A job that cannot be sent brings no answer to dispatch the next one, so the worker takes the next job now.
		while (entry.online && !entry.job && lane.queue.length > 0) {
			const job = lane.queue.shift()!;
			entry.job = job;
			entry.handle.ref();
			try {
				entry.handle.send(
					job.kind === 'chunk'
						? {
								kind: 'chunk',
								id: job.id,
								task: job.task,
								fileName: job.fileName,
								code: job.code,
								context: job.context,
							}
						: compileMessage(job),
				);
			} catch {
				// An input that cannot be cloned runs on the calling thread.
				entry.job = undefined;
				giveBack(job);
			}
		}
	}
	for (const entry of lane.workers) if (!entry.job) entry.handle.unref();
}

// The device facts are the compiler's own functions, which cannot cross to a process: the worker attaches them by name.
function compileMessage(job: CompileJob) {
	const { deviceTargetFacts, ...input } = job.input;
	const named = deviceTargetFacts === DEVICE_TARGET_FACTS;
	return {
		kind: 'compile',
		id: job.id,
		input: named ? input : job.input,
		...(named && { deviceTargetFacts: true }),
		key: job.key,
		store: job.store,
	};
}

// A job no worker can run goes back to the calling thread: a compile by answering nothing, a chunk read by running there.
function giveBack(job: Job): void {
	if (job.kind === 'compile') {
		job.resolve(undefined);
		return;
	}
	try {
		job.resolve(
			runChunkTaskInline(job.task, job.fileName, job.code, job.context as never) as never,
		);
	} catch (error) {
		job.reject(error);
	}
}

/** The most build workers of a kind a process starts: one per core but one, at most seven, or `MARKLESS_COMPILE_WORKERS`. */
export function buildWorkerCount(): number {
	const configured = Number(process.env.MARKLESS_COMPILE_WORKERS);
	if (Number.isInteger(configured) && configured >= 0) return configured;
	return Math.max(0, Math.min(availableParallelism() - 1, 7));
}

/** Runs a chunk read on a build worker, or on the calling thread when the process starts none. */
export function runChunkJob<T extends ChunkTaskName>(
	task: T,
	fileName: string,
	code: string,
	context?: ChunkTaskContext<T>,
): Promise<ChunkTaskResult<T>> {
	chunkReads.size = Math.max(chunkReads.size, buildWorkerCount());
	if (chunkReads.unavailable || chunkReads.size === 0) {
		try {
			return Promise.resolve(runChunkTaskInline(task, fileName, code, context));
		} catch (error) {
			return Promise.reject(error);
		}
	}
	return new Promise((resolve, reject) => {
		enqueue(chunkReads, {
			kind: 'chunk',
			id: nextId++,
			task,
			fileName,
			code,
			context,
			resolve,
			reject,
		});
	});
}

const compileRuns = new Set<Promise<unknown>>();

/**
 * Lets every compile process exit once its compiles and store writes are done. A compile asked for later starts
 * new ones, so this only frees the memory the compiles of a finished module graph held.
 */
export async function retireCompileWorkers(): Promise<void> {
	while (compileRuns.size) await Promise.all(compileRuns);
	const retired = compiles.workers.splice(0);
	for (const { online, handle } of retired) {
		if (online) handle.exit();
		else handle.kill();
	}
	// A process exits once its store writes land, so the build it served ends with its cache on disk.
	await Promise.all(retired.map((entry) => entry.handle.exited));
}

/** Compiles and chunk reads handed to a build worker or waiting for one. */
export function buildWorkerJobsInFlight(): number {
	let count = 0;
	for (const lane of [compiles, chunkReads]) {
		count += lane.queue.length;
		for (const entry of lane.workers) if (entry.job) count++;
	}
	return count;
}

/** Process ids of the compile processes running now. */
export function compileWorkerPids(): number[] {
	return compiles.workers.flatMap((entry) =>
		entry.handle.pid === undefined ? [] : [entry.handle.pid],
	);
}

/** Compiles in child processes; a compile no process can take yet runs on the calling thread. */
export function createCompileWorkerPool(options: {
	readonly size: number;
	readonly store?: CompileStore & { readonly cache: PersistentCompileCache };
}): CompileWorkerPool {
	compiles.size = Math.max(compiles.size, options.size);
	const store = options.store && {
		directory: options.store.directory,
		fingerprint: options.store.fingerprint,
	};
	const writes = new Set<Promise<void>>();
	const runs = new Set<Promise<unknown>>();
	let closed = false;
	return {
		run(input, key) {
			if (closed || options.size === 0) return undefined;
			const run = new Promise<CompileTsrxModuleResult | undefined>((resolve) => {
				enqueue(compiles, {
					kind: 'compile',
					id: nextId++,
					input,
					key,
					store,
					resolve,
					written: (write) => {
						writes.add(write);
						void write.finally(() => writes.delete(write));
						options.store?.cache.track(write);
					},
				});
			});
			runs.add(run);
			compileRuns.add(run);
			void run.finally(() => {
				runs.delete(run);
				compileRuns.delete(run);
			});
			return run;
		},
		async close() {
			closed = true;
			while (runs.size || writes.size) await Promise.all([...runs, ...writes]);
		},
	};
}
