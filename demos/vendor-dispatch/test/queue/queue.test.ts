import { beforeEach, expect, test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import {
	enqueue,
	listTasks,
	maxAttempts,
	runNext,
	type TaskHandlers,
} from '../../server/tasks/queue.ts';
import {
	createTaskRunsTable,
	emptyTaskRuns,
	recordRun,
	taskRunIds,
} from '../fixtures/task-runs.ts';

const failing: TaskHandlers = {
	note: async () => {
		throw new Error('the handler broke');
	},
};

await createTaskRunsTable();

beforeEach(emptyTaskRuns);

test('a due task runs once, is marked done, and keeps its payload', async () => {
	const clock = testClock();
	const task = await enqueue('note', clock.now(), { jobId: 7 }, clock);
	expect(task).toMatchObject({ status: 'pending', attempts: 0, payload: { jobId: 7 } });

	const ran = await runNext(recordRun, clock);
	expect(ran).toMatchObject({ id: task.id, status: 'done', attempts: 1 });
	expect(await taskRunIds()).toEqual([task.id]);
	expect(await runNext(recordRun, clock)).toBeUndefined();
});

test('due tasks run oldest first, then by id', async () => {
	const clock = testClock();
	const minuteAgo = new Date(clock.now().getTime() - 60_000);
	const later = await enqueue('note', clock.now(), {}, clock);
	const earlier = await enqueue('note', minuteAgo, {}, clock);

	expect(await runNext(recordRun, clock)).toMatchObject({ id: earlier.id });
	expect(await runNext(recordRun, clock)).toMatchObject({ id: later.id });
});

test('a handler error records the attempt and the message; the task stays pending', async () => {
	const clock = testClock();
	const task = await enqueue('note', clock.now(), {}, clock);

	expect(await runNext(failing, clock)).toMatchObject({
		id: task.id,
		status: 'pending',
		attempts: 1,
		lastError: 'the handler broke',
	});
});

test('after the maximum number of attempts the task is failed and no longer claimed', async () => {
	const clock = testClock();
	const task = await enqueue('note', clock.now(), {}, clock);
	for (let attempt = 1; attempt < maxAttempts; attempt++) {
		expect(await runNext(failing, clock)).toMatchObject({
			status: 'pending',
			attempts: attempt,
		});
	}

	expect(await runNext(failing, clock)).toMatchObject({
		status: 'failed',
		attempts: maxAttempts,
	});
	expect(await runNext(recordRun, clock)).toBeUndefined();
	expect(await listTasks('failed')).toMatchObject([{ id: task.id }]);
});

test('a task whose type has no handler fails like a throwing handler', async () => {
	const clock = testClock();
	await enqueue('unknown', clock.now(), {}, clock);

	expect(await runNext(recordRun, clock)).toMatchObject({
		status: 'pending',
		attempts: 1,
		lastError: 'No handler for task type unknown',
	});
});
