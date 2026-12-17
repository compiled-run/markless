import { env, waitUntil } from 'cloudflare:workers';
import type { TaskClock } from '../../exports.cloudflare.ts';

// The TaskClock object keeps its alarm across restarts, so nothing starts at boot.
export function startTaskClock(): void {}

export function tasksMayHaveChanged(): void {
	const clock = (env as { TASK_CLOCK: DurableObjectNamespace<TaskClock> }).TASK_CLOCK.getByName(
		'app',
	);
	waitUntil(clock.check());
}
