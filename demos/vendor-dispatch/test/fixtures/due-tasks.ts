import type { Task } from '../../lib/tasks/tasks.ts';
import type { Clock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { enqueue } from '../../server/tasks/queue.ts';

export async function enqueueDueTasks(clock: Clock, count: number): Promise<Task[]> {
	const tasks: Task[] = [];
	for (let index = 0; index < count; index++) {
		tasks.push(await enqueue('note', clock.now(), {}, clock));
	}
	return tasks;
}

export function sortedIds(tasks: Task[]): number[] {
	return tasks.map((task) => task.id).sort(ascending);
}

export function ascending(first: number, second: number): number {
	return first - second;
}

export async function deleteAllTasks() {
	await sql`delete from tasks`;
}
