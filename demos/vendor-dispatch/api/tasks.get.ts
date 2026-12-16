import type { EndpointHttpContext } from '@markless/router';
import { ListTasksQuery, TaskList } from '../lib/tasks/tasks.ts';
import { badRequest, readQuery, reply } from '../lib/validate.ts';
import { respond } from '../server/errors.ts';
import { listTasks } from '../server/tasks/queue.ts';

export default async function list({ url }: EndpointHttpContext) {
	return await respond(async () => {
		const filters = readQuery(url, ListTasksQuery);
		if (!filters.success) return badRequest(filters.issues);
		return reply(TaskList, await listTasks(filters.output.status));
	});
}
