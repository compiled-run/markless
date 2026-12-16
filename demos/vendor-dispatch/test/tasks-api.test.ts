import * as v from 'valibot';
import { expect, test } from 'vitest';
import listTasks from '../api/tasks.get.ts';
import createTask from '../api/tasks.post.ts';
import runTask from '../api/tasks/run.post.ts';
import { Task, TaskList, TaskRun } from '../lib/tasks/tasks.ts';
import { ErrorBody } from '../lib/validate.ts';
import { createJob } from './fixtures/create-job.ts';
import { apiContext } from './support/api.ts';

test('POST /api/tasks answers 201, and GET /api/tasks lists the task by status', async () => {
	const runAt = '2030-01-01T09:00:00Z';
	const payload = { jobId: 1, invoiceId: 2 };

	const created = await post({ type: 'follow-up-unpaid-invoice', runAt, payload });
	expect(created.status).toBe(201);
	const task = v.parse(Task, await created.json());
	expect(task).toMatchObject({ status: 'pending', attempts: 0, runAt: new Date(runAt), payload });

	const pending = await list('?status=pending');
	expect(pending.status).toBe(200);
	expect(v.parse(TaskList, await pending.json())).toEqual([task]);

	const done = await list('?status=done');
	expect(v.parse(TaskList, await done.json())).toEqual([]);
});

test('POST /api/tasks answers 400 naming each bad field', async () => {
	const response = await post({ type: 'send-spam', runAt: 'tomorrow', payload: 'none' });

	expect(response.status).toBe(400);
	expect(Object.keys(await badFields(response)).sort()).toEqual(['payload', 'runAt', 'type']);
});

test('POST /api/tasks answers 400 to a body that is not JSON', async () => {
	const request = new Request('http://localhost/api/tasks', { method: 'POST', body: 'not json' });

	expect((await createTask(apiContext(request, {}))).status).toBe(400);
});

test('GET /api/tasks answers 400 without a known status', async () => {
	expect((await list('')).status).toBe(400);

	const response = await list('?status=sleeping');
	expect(response.status).toBe(400);
	expect(await badFields(response)).toEqual({ status: ['Choose pending, done or failed'] });
});

test('POST /api/tasks/run answers null when nothing is due, and the task once it ran', async () => {
	const nothing = await runNext();
	expect(nothing.status).toBe(200);
	expect(v.parse(TaskRun, await nothing.json())).toEqual({ ran: null });

	const jobId = await createJob();
	const payload = { jobId, invoiceId: 1 };
	await post({ type: 'follow-up-unpaid-invoice', runAt: '2020-01-01T00:00:00Z', payload });

	const run = v.parse(TaskRun, await (await runNext()).json());
	expect(run.ran).toMatchObject({
		type: 'follow-up-unpaid-invoice',
		status: 'done',
		attempts: 1,
	});
});

function post(body: unknown) {
	const request = new Request('http://localhost/api/tasks', {
		method: 'POST',
		body: JSON.stringify(body),
	});
	return createTask(apiContext(request, {}));
}

function runNext() {
	const request = new Request('http://localhost/api/tasks/run', { method: 'POST' });
	return runTask(apiContext(request, {}));
}

function list(query: string) {
	return listTasks(apiContext(new Request(`http://localhost/api/tasks${query}`), {}));
}

async function badFields(response: Response) {
	const body = v.parse(ErrorBody, await response.json());
	return body.fields ?? {};
}
