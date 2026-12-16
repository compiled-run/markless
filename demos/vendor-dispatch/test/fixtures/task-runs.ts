import { sql } from '../../server/db.ts';
import type { TaskHandlers } from '../../server/tasks/queue.ts';

export const recordRun: TaskHandlers = {
	note: async (transaction, task) => {
		await transaction`insert into task_runs (task_id) values (${task.id})`;
	},
};

export async function createTaskRunsTable() {
	await sql`create table task_runs (task_id bigint not null)`;
}

export async function emptyTaskRuns() {
	await sql`delete from task_runs`;
}

export async function taskRunIds(): Promise<number[]> {
	const runs = await sql<{ taskId: number }[]>`
		select task_id
		from task_runs
		order by task_id
	`;
	return runs.map((run) => run.taskId);
}
