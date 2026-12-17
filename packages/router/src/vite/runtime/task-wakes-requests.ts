import { hearChanges } from '../../changes.ts';
import type { CoordinatorStub } from '../../coordinators.ts';

type RequestHooks = { readonly hooks?: { hook(name: 'request', handler: () => void): unknown } };

/**
 * After every change a server instance hears (a write an api/ route ran, a task that finished), the task-wakes
 * coordinator reads every task's next run again. An instance's first request does the same, which heals an alarm a
 * failed call left unarmed.
 */
export function wakeTasksOnChanges(app: RequestHooks, wakes: () => CoordinatorStub): void {
	const wake = () =>
		void wakes()
			.call('wake')
			.catch((error: unknown) => console.error(error));
	hearChanges(wake);
	let woke = false;
	app.hooks?.hook('request', () => {
		if (woke) return;
		woke = true;
		wake();
	});
}
