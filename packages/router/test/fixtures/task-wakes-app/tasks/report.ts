import { defineTask } from 'nitro/task';

export default defineTask({
	meta: { description: 'A task with no next run, so nothing wakes it' },
	run() {
		return { result: 'reported' };
	},
});
