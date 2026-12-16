import type { ISql, TransactionSql } from 'postgres';
import type { Task, TaskStatus } from '../../lib/tasks/tasks.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';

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
	const due = await transaction<Task[]>`
		select *
		from tasks
		where status = 'pending' and run_at <= ${clock.now()}
		order by run_at, id
		limit 1
		for update skip locked
	`;
	return due.at(0);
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
	const [done] = await transaction<Task[]>`
		update tasks
		set status = 'done', attempts = attempts + 1
		where id = ${task.id}
		returning *
	`;
	return done;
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
