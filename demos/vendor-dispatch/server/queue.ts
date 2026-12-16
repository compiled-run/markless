import type { ISql, TransactionSql } from 'postgres';
import type { Task, TaskStatus } from '../lib/tasks.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import claimNextTask from './queue/claim-next-task.sql';
import markTaskDone from './queue/mark-task-done.sql';

type TaskRow = (typeof markTaskDone)['~reylo']['element'];

export type TaskHandler = (transaction: TransactionSql, task: Task, clock: Clock) => Promise<void>;

export type TaskHandlers = Partial<Record<string, TaskHandler>>;

export const maxAttempts = 3;

export async function enqueue(
	type: string,
	runAt: Date,
	payload: Record<string, unknown>,
	clock: Clock,
	database: ISql = sql,
): Promise<Task> {
	const [task] = await database<Task[]>`
		insert into tasks (type, run_at, payload, created_at)
		values (${type}, ${runAt}, ${database.json(payload)}, ${clock.now()})
		returning *
	`;
	return task;
}

export async function runNext(handlers: TaskHandlers, clock: Clock): Promise<Task | undefined> {
	let claimed: Task | undefined;
	try {
		return await sql.begin(async (transaction) => {
			claimed = await claimNext(transaction, clock);
			if (!claimed) return undefined;

			const handler = handlers[claimed.type];
			if (!handler) throw new Error(`No handler for task type ${claimed.type}`);
			await handler(transaction, claimed, clock);

			return await markDone(transaction, claimed);
		});
	} catch (error) {
		if (!claimed) throw error;
		return await recordFailure(claimed, error);
	}
}

export async function claimNext(
	transaction: TransactionSql,
	clock: Clock,
): Promise<Task | undefined> {
	const due = await claimNextTask.run(transaction, { now: clock.now().toISOString() });
	if (!due) return undefined;
	const { payload, runAt, createdAt } = due;
	return {
		...due,
		payload: payload as Task['payload'],
		runAt: new Date(runAt),
		createdAt: new Date(createdAt),
	};
}

function taskFromRow(row: TaskRow): Task {
	return {
		id: Number(row.id),
		type: row.type,
		runAt: new Date(row.run_at),
		payload: row.payload as Task['payload'],
		status: row.status,
		attempts: row.attempts,
		lastError: row.last_error,
		createdAt: new Date(row.created_at),
	};
}

export async function listTasks(status: TaskStatus): Promise<Task[]> {
	return await sql<Task[]>`
		select *
		from tasks
		where status = ${status}
		order by run_at, id
	`;
}

async function markDone(transaction: TransactionSql, task: Task): Promise<Task> {
	const done = await markTaskDone.run(transaction, { id: task.id });
	if (!done) throw new Error(`Task ${task.id} vanished while its claim was held`);
	return taskFromRow(done);
}

async function recordFailure(task: Task, error: unknown): Promise<Task> {
	const message = error instanceof Error ? error.message : String(error);
	const failed = await sql<Task[]>`
		update tasks
		set
			attempts = attempts + 1,
			last_error = ${message},
			status = case when attempts + 1 >= ${maxAttempts} then 'failed' else 'pending' end
		where id = ${task.id} and status = 'pending'
		returning *
	`;
	if (failed.length > 0) return failed[0];

	const [finishedElsewhere] = await sql<Task[]>`
		select *
		from tasks
		where id = ${task.id}
	`;
	return finishedElsewhere;
}
