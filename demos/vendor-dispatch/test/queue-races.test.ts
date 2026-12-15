import postgres from 'postgres';
import { afterAll, beforeEach, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { claimNext, enqueue, runNext, type Task, type TaskHandlers } from '../server/queue.ts';

const iterations = 50;
const claimers = 20;
const otherConnections = postgres(process.env.DATABASE_URL!, {
	max: claimers,
	onnotice: false,
	types: { bigint: { from: [20], parse: (value: string) => Number(value) } },
	transform: postgres.camel,
});

afterAll(() => otherConnections.end());

await sql`create table task_runs (task_id bigint not null)`;

beforeEach(async () => {
	await sql`delete from task_runs`;
});

const recordRun: TaskHandlers = {
	note: async (transaction, task) => {
		await transaction`insert into task_runs (task_id) values (${task.id})`;
	},
};

function barrier(parties: number) {
	let waiting: Array<() => void> = [];
	function releaseWhenFull() {
		if (waiting.length < parties) return;
		const released = waiting;
		waiting = [];
		for (const release of released) release();
	}
	return {
		arrive() {
			return new Promise<void>((resolve) => {
				waiting.push(resolve);
				releaseWhenFull();
			});
		},
		leave() {
			parties -= 1;
			releaseWhenFull();
		},
	};
}

async function enqueueTasks(clock: ReturnType<typeof testClock>, count: number): Promise<Task[]> {
	const tasks: Task[] = [];
	for (let index = 0; index < count; index++) tasks.push(await enqueue(clock, 'note', clock.now(), {}));
	return tasks;
}

function ascending(first: number, second: number) {
	return first - second;
}

function ids(tasks: Task[]) {
	return tasks.map((task) => task.id).sort(ascending);
}

async function emptyQueue() {
	await sql`delete from tasks`;
	await sql`delete from task_runs`;
}

test('two workers and five tasks: every task runs exactly once, while both workers hold a task at the same time', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await emptyQueue();
		const clock = testClock();
		const tasks = await enqueueTasks(clock, 5);
		const bothHoldATask = barrier(2);
		const handlers: TaskHandlers = {
			note: async (transaction, task) => {
				await bothHoldATask.arrive();
				await transaction`insert into task_runs (task_id) values (${task.id})`;
			},
		};
		async function worker() {
			const ran: number[] = [];
			for (let task = await runNext(clock, handlers); task; task = await runNext(clock, handlers)) ran.push(task.id);
			bothHoldATask.leave();
			return ran;
		}

		const [first, second] = await Promise.all([worker(), worker()]);

		expect(first.length).toBeGreaterThan(0);
		expect(second.length).toBeGreaterThan(0);
		expect([...first, ...second].sort(ascending)).toEqual(ids(tasks));
		const runs = await sql<{ taskId: number }[]>`select task_id from task_runs order by task_id`;
		expect(runs.map((run) => run.taskId)).toEqual(ids(tasks));
		expect(await sql`select id from tasks where status <> 'done'`).toEqual([]);
	}
});

test('twenty claimers and five tasks: five distinct claims, and nobody waits on a locked row', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await emptyQueue();
		const clock = testClock();
		const tasks = await enqueueTasks(clock, 5);
		const everyoneHasClaimed = barrier(claimers);

		const claims = await Promise.all(
			Array.from({ length: claimers }, () =>
				otherConnections.begin(async (transaction) => {
					const task = await claimNext(transaction, clock);
					await everyoneHasClaimed.arrive();
					return task?.id;
				}),
			),
		);

		const claimed = claims.filter((id) => id !== undefined);
		expect(claimed.sort(ascending)).toEqual(ids(tasks));
		expect(claims.filter((id) => id === undefined)).toHaveLength(claimers - 5);
	}
});

test('a handler that throws after writing leaves no partial write, and the task is pending again', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await emptyQueue();
		const clock = testClock();
		const [task] = await enqueueTasks(clock, 1);
		const handlers: TaskHandlers = {
			note: async (transaction) => {
				await transaction`insert into task_runs (task_id) values (${task.id})`;
				throw new Error('broke after writing');
			},
		};

		expect(await runNext(clock, handlers)).toMatchObject({ id: task.id, status: 'pending', attempts: 1 });
		expect(await sql`select task_id from task_runs`).toEqual([]);
		expect(await runNext(clock, recordRun)).toMatchObject({ id: task.id, status: 'done', attempts: 2 });
	}
});

test('a failure recorded after another worker has finished the task does not make it pending again', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await emptyQueue();
		const clock = testClock();
		const [task] = await enqueueTasks(clock, 1);
		let otherWorker: Promise<unknown> | undefined;
		const throwOnceOtherWorkerWaits: TaskHandlers = {
			note: async (transaction) => {
				const [{ workerPid }] = await transaction`select pg_backend_pid() as worker_pid`;
				let otherPid: number | undefined;
				otherWorker = otherConnections.begin(async (other) => {
					[{ otherPid }] = await other`select pg_backend_pid() as other_pid`;
					await other`select id from tasks where id = ${task.id} for update`;
					await other`update tasks set status = 'done', attempts = attempts + 1 where id = ${task.id}`;
				});
				for (;;) {
					if (otherPid === undefined) {
						await transaction`select 1`;
						continue;
					}
					const [{ blockers }] = await transaction`select pg_blocking_pids(${otherPid}::int) as blockers`;
					if (blockers.includes(workerPid)) break;
				}
				throw new Error('broke while the other worker waited');
			},
		};

		const afterFailure = await runNext(clock, throwOnceOtherWorkerWaits);
		await otherWorker;
		expect(afterFailure).toMatchObject({ id: task.id, status: 'done' });
		expect(await sql`select status from tasks where id = ${task.id}`).toEqual([{ status: 'done' }]);
	}
});

test('a worker whose connection is killed mid-handler leaves the task claimable', async () => {
	for (let iteration = 0; iteration < iterations; iteration++) {
		await emptyQueue();
		const clock = testClock();
		const [task] = await enqueueTasks(clock, 1);
		const killOwnConnection: TaskHandlers = {
			note: async (transaction) => {
				await transaction`insert into task_runs (task_id) values (${task.id})`;
				const [{ pid }] = await transaction`select pg_backend_pid() as pid`;
				const [{ stopped }] = await otherConnections`select pg_terminate_backend(${pid}, 5000) as stopped`;
				expect(stopped).toBe(true);
				await transaction`select 1`;
			},
		};

		const killed = await runNext(clock, killOwnConnection);
		expect(killed).toMatchObject({ id: task.id, status: 'pending', attempts: 1 });
		expect(killed?.lastError).toMatch(/terminating connection/);
		expect(await sql`select task_id from task_runs`).toEqual([]);

		expect(await runNext(clock, recordRun)).toMatchObject({ id: task.id, status: 'done', attempts: 2 });
		expect(await sql`select task_id from task_runs`).toEqual([{ taskId: task.id }]);
	}
});
