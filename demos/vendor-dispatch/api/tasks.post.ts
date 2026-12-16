import type { EndpointHttpContext } from '@markless/router';
import { CreateTaskRequest, Task } from '../lib/tasks/tasks.ts';
import { badRequest, readBody, reply } from '../lib/validate.ts';
import { systemClock } from '../server/clock.ts';
import { respond } from '../server/errors.ts';
import { enqueue } from '../server/tasks/queue.ts';

export default async function create({ request }: EndpointHttpContext) {
	return await respond(async () => {
		const input = await readBody(request, CreateTaskRequest);
		if (!input.success) return badRequest(input.issues);
		const { type, runAt, payload } = input.output;
		return reply(Task, await enqueue(type, runAt, payload, systemClock), 201);
	});
}
