import { afterAll, expect, test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { claimNext, runNext, type TaskHandlers } from '../../server/tasks/queue.ts';
import { barrier } from '../fixtures/barrier.ts';
import { openOtherConnections } from '../fixtures/connections.ts';
import { ascending, deleteAllTasks, enqueueDueTasks, sortedIds } from '../fixtures/due-tasks.ts';
import { createTaskRunsTable, emptyTaskRuns, taskRunIds } from '../fixtures/task-runs.ts';

const iterations = 50;
const claimers = 20;
const otherConnections = openOtherConnections(claimers);

await createTaskRunsTable();

afterAll(() => otherConnections.end());

test('two workers, five tasks: each task runs once while both hold a task', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await deleteAllTasks();
		await emptyTaskRuns();
		const clock = testClock();
		const tasks = await enqueueDueTasks(clock, 5);
		const bothHoldATask = barrier(2);

		const handlers: TaskHandlers = {
			note: async (transaction, task) => {
				await bothHoldATask.arrive();
				await transaction`insert into task_runs (task_id) values (${task.id})`;
			},
		};

		async function worker(): Promise<number[]> {
			const ran: number[] = [];
			let task = await runNext(handlers, clock);
			while (task) {
				ran.push(task.id);
				task = await runNext(handlers, clock);
			}
			bothHoldATask.leave();
			return ran;
		}

		const [first, second] = await Promise.all([worker(), worker()]);

		expect(first.length).toBeGreaterThan(0);
		expect(second.length).toBeGreaterThan(0);
		expect([...first, ...second].sort(ascending)).toEqual(sortedIds(tasks));
		expect(await taskRunIds()).toEqual(sortedIds(tasks));
	}
});

test('twenty claimers, five tasks: five distinct claims, and nobody waits on a lock', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await deleteAllTasks();
		await emptyTaskRuns();
		const clock = testClock();
		const tasks = await enqueueDueTasks(clock, 5);
		const everyoneHasClaimed = barrier(claimers);

		const claimedIds = await Promise.all(
			Array.from({ length: claimers }, () =>
				otherConnections.begin(async (transaction) => {
					const task = await claimNext(transaction, clock);
					await everyoneHasClaimed.arrive();
					return task?.id;
				}),
			),
		);

		const claimed = claimedIds.filter((id) => id !== undefined);
		expect(claimed.sort(ascending)).toEqual(sortedIds(tasks));
	}
});
