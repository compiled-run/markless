import type { Queue } from './load-tasks.ts';
import { taskTitle } from './task-text.ts';

export function runOutcome(ran: string | null, queue: Queue): string {
	if (ran === null) return '';
	if (ran === 'nothing') return 'Nothing was due, so no task ran.';

	const done = queue.done.find((task) => String(task.id) === ran);
	if (done) return `Ran task ${done.id}, ${taskTitle(done.type)}. It is done.`;

	const failed = queue.failed.find((task) => String(task.id) === ran);
	if (failed) return `Ran task ${failed.id}, ${taskTitle(failed.type)}. It failed for good.`;

	return `Ran task ${ran}. It failed and will be tried again.`;
}
