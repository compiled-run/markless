// Fence highlighting runs in worker processes: the type checker behind the hovers costs seconds of CPU.
// Not threads: those share the lock around Node's own modules, and under the CPU profiler its waiters can sleep for good.
import { fork, type ChildProcess } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FenceRenderer } from './highlight-code.ts';

export type FencePoolOptions = {
	/** Where rendered fences persist between builds; false renders every fence afresh. */
	readonly cacheDir: string | false;
	readonly workers: number;
};

export type FencePool = {
	readonly render: FenceRenderer;
	/** Lets every fence already sent finish, then ends every worker process; a later render starts new ones. */
	close(): Promise<void>;
};

type Reply = { readonly id: number; readonly html?: string | null; readonly error?: string };

type Waiting = {
	resolve(html: string | undefined): void;
	reject(error: Error): void;
	readonly settled: Promise<unknown>;
};

type Lane = { readonly worker: ChildProcess; readonly waiting: Map<number, Waiting> };

const SITE_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export const DEFAULT_FENCE_CACHE_DIR = join(SITE_ROOT, 'node_modules', '.cache', 'markless-fences');

export function createFencePool(options: FencePoolOptions): FencePool {
	const lanes: Lane[] = [];
	const rendered = new Map<string, Promise<string | undefined>>();
	let nextId = 0;

	const spawn = (): Lane => {
		const worker = fork(
			fileURLToPath(new URL('./fence-worker.ts', import.meta.url)),
			options.cacheDir === false ? [] : [options.cacheDir],
			// Parent flags (a test runner's `--conditions`, `--input-type`) would change what the worker loads.
			{ execArgv: [] },
		);
		const lane: Lane = { worker, waiting: new Map() };
		holdOpen(worker, false);
		worker.on('message', (reply: Reply) => {
			const wait = lane.waiting.get(reply.id);
			if (!wait) return;
			lane.waiting.delete(reply.id);
			if (lane.waiting.size === 0) holdOpen(worker, false);
			if (reply.error !== undefined) wait.reject(new Error(reply.error));
			else wait.resolve(reply.html ?? undefined);
		});
		const lost = (error: Error) => {
			const index = lanes.indexOf(lane);
			if (index !== -1) lanes.splice(index, 1);
			for (const wait of lane.waiting.values()) wait.reject(error);
			lane.waiting.clear();
		};
		worker.on('error', lost);
		worker.on('exit', (code, signal) =>
			lost(new Error(`The fence worker ended (${signal ?? `exit code ${code}`}) before it answered.`)),
		);
		lanes.push(lane);
		return lane;
	};

	const laneFor = (): Lane => {
		const idle = lanes.find((lane) => lane.waiting.size === 0);
		if (idle) return idle;
		if (lanes.length < options.workers) return spawn();
		return lanes.reduce((least, lane) =>
			lane.waiting.size < least.waiting.size ? lane : least,
		);
	};

	const send = (code: string, fenceLanguage: string): Promise<string | undefined> => {
		const lane = laneFor();
		const id = nextId++;
		let settle!: Pick<Waiting, 'resolve' | 'reject'>;
		const html = new Promise<string | undefined>((resolve, reject) => (settle = { resolve, reject }));
		// A pending reply keeps the process alive; an idle pool never does.
		if (lane.waiting.size === 0) holdOpen(lane.worker, true);
		lane.waiting.set(id, { ...settle, settled: html.catch(() => {}) });
		lane.worker.send({ id, code, fenceLanguage });
		return html;
	};

	return {
		render(code, fenceLanguage) {
			const key = `${fenceLanguage}\0${code}`;
			let html = rendered.get(key);
			if (!html) rendered.set(key, (html = send(code, fenceLanguage)));
			return html;
		},
		async close() {
			// A dev server restart closes the pool mid-render; rejecting the waiting fences failed renders no one could still catch.
			const closing = lanes.splice(0);
			await Promise.all(closing.flatMap((lane) => [...lane.waiting.values()].map((wait) => wait.settled)));
			for (const [key, html] of rendered) html.catch(() => rendered.delete(key));
			await Promise.all(closing.map((lane) => ended(lane.worker)));
		},
	};
}

// Whether this process waits for the worker before it exits.
function holdOpen(worker: ChildProcess, hold: boolean) {
	if (hold) {
		worker.ref();
		worker.channel?.ref();
	} else {
		worker.unref();
		worker.channel?.unref();
	}
}

function ended(worker: ChildProcess): Promise<void> {
	return new Promise((resolve) => {
		if (worker.pid === undefined || worker.exitCode !== null || worker.signalCode !== null)
			return resolve();
		worker.ref();
		worker.once('exit', () => resolve());
		worker.kill('SIGKILL');
	});
}

let shared: FencePool | undefined;

export function sharedFencePool(): FencePool {
	shared ??= createFencePool({
		cacheDir: process.env.MARKLESS_FENCE_CACHE === '0' ? false : DEFAULT_FENCE_CACHE_DIR,
		workers: Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2))),
	});
	return shared;
}

/** An unreferenced idle worker still holds its type checker, so whoever ends the build or server ends the pool. */
export async function closeSharedFencePool(): Promise<void> {
	await shared?.close();
}
