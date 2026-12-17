import { hearChanges } from '../../changes.ts';
import { taskWakes, type TaskWakes, type WakingTasks } from './task-wakes.ts';

// setTimeout fires at once for a delay past 2^31 - 1 ms; a later time wakes at that bound and arms again.
const LONGEST_TIMEOUT_MS = 2 ** 31 - 1;

type ClosingApp = { readonly hooks?: { hook(name: 'close', handler: () => void): unknown } };

/**
 * A long-lived server's wakes: one in-process timer, armed when the server starts and again after every change it
 * hears (a write an api/ route ran, a task that finished), since a change can add or move due work.
 */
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
	const stopHearing = hearChanges(() => void wakes.recompute());
	app?.hooks?.hook('close', () => {
		closed = true;
		stopHearing();
		clearTimeout(timer);
	});
	void wakes.recompute();
	return wakes;
}
