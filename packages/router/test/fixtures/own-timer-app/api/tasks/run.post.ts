import type { EndpointHttpContext } from '@markless/router';
import { runTasksSecret } from '../../server/run-tasks.ts';
import { store } from '../../server/store.ts';

// Runs every task whose time has come, then says when the next one is. Only the app's own timer may call it.
export default async function runTasks({ request }: EndpointHttpContext) {
	if (request.headers.get('authorization') !== `Bearer ${runTasksSecret()}`)
		return new Response('Not found', { status: 404 });
	while (await store<{ id: number } | null>('claim', {})) {}
	const { runAt } = await store<{ runAt: number | null }>('next');
	return { next: runAt };
}
