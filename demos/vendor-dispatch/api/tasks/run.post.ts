import type { EndpointHttpContext } from '@markless/router';
import { TaskRun } from '../../lib/tasks/tasks.ts';
import { reply, seeOther, sentByForm } from '../../lib/validate.ts';
import { systemClock } from '../../server/clock.ts';
import { respond } from '../../server/errors.ts';
import { handlers } from '../../server/tasks/handlers.ts';
import { runNext } from '../../server/tasks/queue.ts';

export default async function run({ request }: EndpointHttpContext) {
	return await respond(async () => {
		const ran = (await runNext(handlers, systemClock)) ?? null;
		if (sentByForm(request)) return seeOther(`/queue?ran=${ran?.id ?? 'nothing'}`);
		return reply(TaskRun, { ran });
	});
}
