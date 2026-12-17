import { defineTask } from 'nitro/task';
import { store } from '../server/store.ts';

export default defineTask({
	meta: { description: 'Runs every deadline that is due' },
	async run() {
		let ran = 0;
		while (await store<{ id: number } | null>('claim', { by: 'task' })) ran++;
		return { result: ran };
	},
});

export async function nextRun(): Promise<number | null> {
	return (await store<{ runAt: number | null }>('next')).runAt;
}
