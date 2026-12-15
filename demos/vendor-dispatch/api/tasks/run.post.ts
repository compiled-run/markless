import { TaskRun } from '../../lib/tasks.ts';
import { reply } from '../../lib/validate.ts';
import { systemClock } from '../../server/clock.ts';
import { handlers } from '../../server/queue-handlers.ts';
import { runNext } from '../../server/queue.ts';

export default async function run() {
	return reply(TaskRun, { ran: (await runNext(systemClock, handlers)) ?? null });
}
