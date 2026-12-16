import { getJson } from '../read-json.ts';
import { type Task, TaskList, type TaskStatus } from './tasks.ts';

export type Queue = {
	readonly pending: Task[];
	readonly done: Task[];
	readonly failed: Task[];
	readonly checkedAt: Date;
};

export async function loadQueue(signal: AbortSignal): Promise<Queue> {
	const [pending, done, failed] = await Promise.all([
		loadTasks('pending', signal),
		loadTasks('done', signal),
		loadTasks('failed', signal),
	]);
	return { pending, done, failed, checkedAt: new Date() };
}

async function loadTasks(status: TaskStatus, signal: AbortSignal): Promise<Task[]> {
	if (import.meta.env.SSR) {
		const { listTasks } = await import('../../server/tasks/queue.ts');
		return await listTasks(status);
	}
	return await getJson(`/api/tasks?status=${status}`, TaskList, signal);
}
