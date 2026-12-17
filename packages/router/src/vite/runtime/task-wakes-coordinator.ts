import type { Coordinator, CoordinatorPlace } from '../../coordinators.ts';
import { taskWakes, type TaskWakes, type WakingTasks } from './task-wakes.ts';

/**
 * The task-wakes coordinator: one alarm for the whole app, at the earliest time any waking task's `nextRun` reads. It
 * reads every task again when it is made (a server start, an object waking), when told a change happened, and after
 * each run, so the app's store stays the only record of what is due.
 */
export function taskWakesCoordinator(tasks: WakingTasks, run: (name: string) => Promise<unknown>) {
	return class TaskWakesCoordinator implements Coordinator {
		readonly #wakes: TaskWakes;

		constructor(place: CoordinatorPlace) {
			this.#wakes = taskWakes(
				tasks,
				{
					async set(at) {
						if ((await place.getAlarm()) !== at) await place.setAlarm(at);
					},
				},
				run,
			);
			void this.#wakes.recompute();
		}

		wake(): Promise<void> {
			return this.#wakes.recompute();
		}

		alarm(): Promise<void> {
			return this.#wakes.fire();
		}
	};
}
