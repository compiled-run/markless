import * as v from 'valibot';
import { expect, test } from 'vitest';
import listTasks from '../api/tasks.get.ts';
import createTask from '../api/tasks.post.ts';
import runTask from '../api/tasks/run.post.ts';
import { Task, TaskList, TaskRun } from '../lib/tasks.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { createSite } from '../server/sites.ts';
import { apiContext } from './support/api.ts';

function post(body: unknown) {
	const request = new Request('http://localhost/api/tasks', { method: 'POST', body: JSON.stringify(body) });
	return createTask(apiContext(request));
}

function list(query: string) {
	return listTasks(apiContext(new Request(`http://localhost/api/tasks${query}`)));
}

async function createJob(): Promise<number> {
	const clock = testClock();
	const site = await createSite({ name: 'Riverside works', lat: 52.2, lng: 0.12 });
	const [job] = await sql<{ id: number }[]>`
		insert into jobs (site_id, trade, title, created_at, updated_at)
		values (${site.id}, 'plumbing', 'Leaking pipe', ${clock.now()}, ${clock.now()})
		returning id
	`;
	return job.id;
}

test('POST /api/tasks answers 201 with the task, and GET /api/tasks lists it by status', async () => {
	const created = await post({ type: 'follow-up-unpaid-invoice', runAt: '2030-01-01T09:00:00Z', payload: { jobId: 1, invoiceId: 2 } });
	expect(created.status).toBe(201);
	const task = v.parse(Task, await created.json());
	expect(task).toMatchObject({ status: 'pending', attempts: 0, runAt: new Date('2030-01-01T09:00:00Z') });

	const pending = await list('?status=pending');
	expect(pending.status).toBe(200);
	expect(v.parse(TaskList, await pending.json())).toEqual([task]);
	expect(v.parse(TaskList, await (await list('?status=done')).json())).toEqual([]);
});

test('POST /api/tasks answers 400 naming each bad field', async () => {
	const response = await post({ type: 'send-spam', runAt: 'tomorrow', payload: 'none' });
	expect(response.status).toBe(400);
	const body = await response.json();
	expect(Object.keys(body.fields).sort()).toEqual(['payload', 'runAt', 'type']);
});

test('POST /api/tasks answers 400 to a body that is not JSON', async () => {
	const request = new Request('http://localhost/api/tasks', { method: 'POST', body: 'not json' });
	expect((await createTask(apiContext(request))).status).toBe(400);
});

test('GET /api/tasks answers 400 without a known status', async () => {
	expect((await list('')).status).toBe(400);
	const response = await list('?status=sleeping');
	expect(response.status).toBe(400);
	expect((await response.json()).fields.status).toEqual(['Choose pending, done or failed']);
});

test('POST /api/tasks/run answers with null when nothing is due, and with the task after it ran', async () => {
	const nothing = await runTask();
	expect(nothing.status).toBe(200);
	expect(v.parse(TaskRun, await nothing.json())).toEqual({ ran: null });

	const jobId = await createJob();
	await post({ type: 'follow-up-unpaid-invoice', runAt: '2020-01-01T00:00:00Z', payload: { jobId, invoiceId: 1 } });
	const ran = v.parse(TaskRun, await (await runTask()).json());
	expect(ran.ran).toMatchObject({ type: 'follow-up-unpaid-invoice', status: 'done', attempts: 1 });
});
