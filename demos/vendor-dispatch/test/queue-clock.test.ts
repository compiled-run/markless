import { beforeEach, expect, test } from 'vitest';
import { systemClock, testClock } from '../server/clock.ts';
import { enqueue, runNext } from '../server/queue.ts';
import { createTaskRunsTable, emptyTaskRuns, recordRun } from './fixtures/task-runs.ts';

const dayInMilliseconds = 24 * 60 * 60 * 1000;

await createTaskRunsTable();

beforeEach(emptyTaskRuns);

test('a task three days ahead runs only once the clock has moved three days', async () => {
	const clock = testClock();
	const threeDaysAhead = new Date(clock.now().getTime() + 3 * dayInMilliseconds);
	const task = await enqueue(clock, 'note', threeDaysAhead, {});
	expect(await runNext(clock, recordRun)).toBeUndefined();

	clock.advance(2.9);
	expect(await runNext(clock, recordRun)).toBeUndefined();

	clock.advance(0.1);
	expect(await runNext(clock, recordRun)).toMatchObject({ id: task.id, status: 'done' });
});

test('the queue reads time only from its clock, not from the database or the machine', async () => {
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
