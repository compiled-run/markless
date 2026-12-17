import { defineTask } from 'nitro/task';
import { bump } from '../server/channels.ts';

export default defineTask({
	meta: { description: 'Moves the deadline channel on, as a due-date check would' },
	run() {
		return { result: bump('deadline') };
	},
});
