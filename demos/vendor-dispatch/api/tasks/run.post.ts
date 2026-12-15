import { TaskRun } from '../../lib/tasks.ts';
import { reply } from '../../lib/validate.ts';
import { systemClock } from '../../server/clock.ts';
import { handlers } from '../../server/queue-handlers.ts';
import { runNext } from '../../server/queue.ts';

export default async function run() {
	const ran = await runNext(handlers, systemClock);
	return reply(TaskRun, { ran: ran ?? null });
}
