import { beforeEach, expect, test } from 'vitest';
import { systemClock, testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { enqueue, listTasks, maxAttempts, runNext, type TaskHandlers } from '../server/queue.ts';

await sql`create table task_runs (task_id bigint not null)`;

beforeEach(async () => {
	await sql`delete from task_runs`;
});

const recordRun: TaskHandlers = {
	note: async (transaction, task) => {
		await transaction`insert into task_runs (task_id) values (${task.id})`;
	},
};

const failing: TaskHandlers = {
	note: async () => {
		throw new Error('the handler broke');
	},
};

test('a due task runs once, is marked done, and keeps its payload', async () => {
	const clock = testClock();
	const task = await enqueue(clock, 'note', clock.now(), { jobId: 7 });
	expect(task).toMatchObject({ status: 'pending', attempts: 0, lastError: null, payload: { jobId: 7 } });

	const ran = await runNext(clock, recordRun);
	expect(ran).toMatchObject({ id: task.id, status: 'done', attempts: 1 });
	expect(await sql`select task_id from task_runs`).toEqual([{ taskId: task.id }]);
	expect(await runNext(clock, recordRun)).toBeUndefined();
});

test('due tasks run oldest first, then by id', async () => {
	const clock = testClock();
	const later = await enqueue(clock, 'note', clock.now(), {});
	const earlier = await enqueue(clock, 'note', new Date(clock.now().getTime() - 60_000), {});
	expect((await runNext(clock, recordRun))?.id).toBe(earlier.id);
	expect((await runNext(clock, recordRun))?.id).toBe(later.id);
});

test('a handler error records the attempt and the message, and the task stays pending', async () => {
	const clock = testClock();
	const task = await enqueue(clock, 'note', clock.now(), {});
	const ran = await runNext(clock, failing);
	expect(ran).toMatchObject({ id: task.id, status: 'pending', attempts: 1, lastError: 'the handler broke' });
});

test('after the maximum number of attempts the task is failed and no longer claimed', async () => {
	const clock = testClock();
	const task = await enqueue(clock, 'note', clock.now(), {});
	for (let attempt = 1; attempt < maxAttempts; attempt++) {
		expect(await runNext(clock, failing)).toMatchObject({ status: 'pending', attempts: attempt });
	}
	expect(await runNext(clock, failing)).toMatchObject({ id: task.id, status: 'failed', attempts: maxAttempts });
	expect(await runNext(clock, recordRun)).toBeUndefined();
	expect(await listTasks('failed')).toMatchObject([{ id: task.id }]);
});

test('a task whose type has no handler fails like a throwing handler', async () => {
	const clock = testClock();
	await enqueue(clock, 'unknown', clock.now(), {});
	expect(await runNext(clock, recordRun)).toMatchObject({
		status: 'pending',
		attempts: 1,
		lastError: 'No handler for task type unknown',
	});
});

test('a task scheduled three days ahead waits until the clock has moved three days', async () => {
	const clock = testClock();
	const task = await enqueue(clock, 'note', new Date(clock.now().getTime() + 3 * 24 * 60 * 60 * 1000), {});
	expect(await runNext(clock, recordRun)).toBeUndefined();
	clock.advance(2.9);
	expect(await runNext(clock, recordRun)).toBeUndefined();
	clock.advance(0.1);
	expect(await runNext(clock, recordRun)).toMatchObject({ id: task.id, status: 'done' });
});

test('the queue reads time only from its clock, never from the database or the machine', async () => {
	const frozenInThePast = testClock(new Date('2026-01-05T09:00:00Z'));
	const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
	const task = await enqueue(frozenInThePast, 'note', anHourAgo, {});

	expect(await runNext(frozenInThePast, recordRun)).toBeUndefined();
	expect(await runNext(systemClock, recordRun)).toMatchObject({ id: task.id, status: 'done' });
});

test('the created time comes from the clock', async () => {
	const clock = testClock(new Date('2026-04-01T00:00:00Z'));
	const task = await enqueue(clock, 'note', clock.now(), {});
	expect(task.createdAt).toEqual(new Date('2026-04-01T00:00:00Z'));
});
