import { taskWakes, type TaskWakes, type WakingTasks } from './task-wakes.ts';

// The Nitro plugin that starts the wakes and the api/ routes that report writes are separate bundles in one process.
const PROCESS_WAKES = Symbol.for('@markless/router/process-wakes');

type Scope = { [PROCESS_WAKES]?: TaskWakes };

// setTimeout fires at once for a delay past 2^31 - 1 ms; a later time wakes at that bound and arms again.
const LONGEST_TIMEOUT_MS = 2 ** 31 - 1;

type ClosingApp = { readonly hooks?: { hook(name: 'close', handler: () => void): unknown } };

/** A long-lived server's wakes: one in-process timer, armed when the server starts and after every write it runs. */
export function startProcessWakes(
	tasks: WakingTasks,
	run: (name: string) => Promise<unknown>,
	app?: ClosingApp,
): TaskWakes {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let closed = false;
	const wakes = taskWakes(
		tasks,
		{
			set(at) {
				clearTimeout(timer);
				timer = undefined;
				if (at === null || closed) return;
				timer = setTimeout(
					() => void wakes.fire(),
					Math.min(Math.max(at - Date.now(), 0), LONGEST_TIMEOUT_MS),
				);
				// A wake alone does not keep a stopping server alive.
				timer.unref?.();
			},
		},
		run,
	);
	(globalThis as Scope)[PROCESS_WAKES] = wakes;
	app?.hooks?.hook('close', () => {
		closed = true;
		clearTimeout(timer);
	});
	void wakes.recompute();
	return wakes;
}

/** After a write an api/ route ran: the write may have added or moved work, so each task reads its next run again. */
export function wakeAfterWrite(): void {
	void (globalThis as Scope)[PROCESS_WAKES]?.recompute();
}
