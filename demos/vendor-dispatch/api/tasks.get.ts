import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { TaskList, TaskListQuery } from '../lib/tasks.ts';
import { badRequest, reply } from '../lib/validate.ts';
import { listTasks } from '../server/queue.ts';

export default async function list({ url }: EndpointHttpContext) {
	const query = v.safeParse(TaskListQuery, Object.fromEntries(url.searchParams));
	if (!query.success) return badRequest(query.issues);
	return reply(TaskList, await listTasks(query.output.status));
}
