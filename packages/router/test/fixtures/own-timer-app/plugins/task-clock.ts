import { definePlugin } from 'nitro';
import { startTaskClock, tasksMayHaveChanged } from '#task-clock';
import { runTasksPath } from '../server/run-tasks.ts';

const reads = new Set(['GET', 'HEAD', 'OPTIONS']);

export default definePlugin((app) => {
	startTaskClock(app);
	// Any write may have added or moved a task; the run route's own answer already set the clock.
	app.hooks.hook('response', (_response, event) => {
		if (reads.has(event.req.method) || new URL(event.req.url).pathname === runTasksPath) return;
		tasksMayHaveChanged();
	});
});
