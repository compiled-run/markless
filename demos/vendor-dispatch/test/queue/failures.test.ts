import { afterAll, expect, test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { runNext, type TaskHandlers } from '../../server/tasks/queue.ts';
import { backendPid, openOtherConnections, waitUntilBlockedBy } from '../fixtures/connections.ts';
import { deleteAllTasks, enqueueDueTasks } from '../fixtures/due-tasks.ts';
import {
	createTaskRunsTable,
	emptyTaskRuns,
	recordRun,
	taskRunIds,
} from '../fixtures/task-runs.ts';

const iterations = 50;
const otherConnections = openOtherConnections(2);

await createTaskRunsTable();

afterAll(() => otherConnections.end());

test('a handler that throws after writing leaves nothing behind but a pending task', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await deleteAllTasks();
		await emptyTaskRuns();
		const clock = testClock();
		const [task] = await enqueueDueTasks(clock, 1);

		const throwAfterWriting: TaskHandlers = {
			note: async (transaction) => {
				await transaction`insert into task_runs (task_id) values (${task.id})`;
				throw new Error('broke after writing');
			},
		};

		const afterFailure = await runNext(throwAfterWriting, clock);
		expect(afterFailure).toMatchObject({ id: task.id, status: 'pending', attempts: 1 });
		expect(await taskRunIds()).toEqual([]);

		const afterRetry = await runNext(recordRun, clock);
		expect(afterRetry).toMatchObject({ id: task.id, status: 'done', attempts: 2 });
		expect(await taskRunIds()).toEqual([task.id]);
	}
});

test('a failure recorded after another worker finished the task leaves it done', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await deleteAllTasks();
		await emptyTaskRuns();
		const clock = testClock();
		const [task] = await enqueueDueTasks(clock, 1);
		let otherWorkerFinished: Promise<void> = Promise.resolve();

		const throwWhileAnotherWorkerWaits: TaskHandlers = {
			note: async (transaction) => {
				const workerPid = await backendPid(transaction);
				const otherWorker = finishOnOtherConnection(task.id);
				otherWorkerFinished = otherWorker.finished;
				await waitUntilBlockedBy(transaction, await otherWorker.pid, workerPid);
				throw new Error('broke while another worker waited');
			},
		};

		const afterFailure = await runNext(throwWhileAnotherWorkerWaits, clock);
		await otherWorkerFinished;

		expect(afterFailure).toMatchObject({ id: task.id, status: 'done' });
		expect(await sql`select status from tasks`).toEqual([{ status: 'done' }]);
	}
});

test('a worker whose connection is killed mid-handler leaves the task claimable', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await deleteAllTasks();
		await emptyTaskRuns();
		const clock = testClock();
		const [task] = await enqueueDueTasks(clock, 1);

		const killOwnConnection: TaskHandlers = {
			note: async (transaction) => {
				await transaction`insert into task_runs (task_id) values (${task.id})`;
				expect(await terminate(await backendPid(transaction))).toBe(true);
				await transaction`select 1`;
			},
		};

		const killed = await runNext(killOwnConnection, clock);
		expect(killed).toMatchObject({ id: task.id, status: 'pending', attempts: 1 });
		expect(killed?.lastError).toMatch(/terminating connection/);
		expect(await taskRunIds()).toEqual([]);

		const afterRetry = await runNext(recordRun, clock);
		expect(afterRetry).toMatchObject({ id: task.id, status: 'done', attempts: 2 });
		expect(await taskRunIds()).toEqual([task.id]);
	}
});

function finishOnOtherConnection(taskId: number) {
	let reportPid: (pid: number) => void = () => {};
	const pid = new Promise<number>((resolve) => {
		reportPid = resolve;
	});

	const finished = otherConnections.begin(async (other) => {
		reportPid(await backendPid(other));
		// The queued table lock is granted at rollback, so the failure update waits behind it.
		await other`lock table tasks in exclusive mode`;
		await other`
			update tasks
			set status = 'done', attempts = attempts + 1
			where id = ${taskId}
		`;
	});

	return { pid, finished };
}

async function terminate(pid: number): Promise<boolean> {
	const [row] = await otherConnections<{ stopped: boolean }[]>`
		select pg_terminate_backend(${pid}::int, 5000) as stopped
	`;
	return row.stopped;
}
