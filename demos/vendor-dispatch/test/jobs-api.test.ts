import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { expect, test } from 'vitest';
import listJobs from '../api/jobs.get.ts';
import createJob from '../api/jobs.post.ts';
import jobDetail from '../api/jobs/[id].get.ts';
import queueAgentRun from '../api/jobs/[id]/agent.post.ts';
import addQuote from '../api/jobs/[id]/quotes.post.ts';
import moveJob from '../api/jobs/[id]/transition.post.ts';
import approveQuote from '../api/quotes/[id]/approve.post.ts';
import rejectQuote from '../api/quotes/[id]/reject.post.ts';
import { Job } from '../lib/jobs.ts';
import { Quote } from '../lib/quotes.ts';
import { systemClock } from '../server/clock.ts';
import { handlers } from '../server/queue-handlers.ts';
import { runNext } from '../server/queue.ts';
import { createSite } from '../server/sites.ts';
import { createVendor } from '../server/vendors.ts';
import { apiContext } from './support/api.ts';

type Handler<Params extends object> = (context: EndpointHttpContext<Params>) => Promise<Response>;

async function call<Params extends object>(
	handler: Handler<Params>,
	path: string,
	options: { body?: unknown; params: Params },
) {
	const init =
		options.body === undefined
			? { method: 'GET' }
			: { method: 'POST', body: JSON.stringify(options.body) };
	const response = await handler(
		apiContext(new Request(`http://localhost${path}`, init), options.params),
	);
	return { status: response.status, body: await response.json() };
}

async function site() {
	return await createSite({ name: 'Station', lat: 51.45, lng: -2.58 });
}

async function vendor() {
	return await createVendor({
		name: 'Bright sparks',
		lat: 51.46,
		lng: -2.58,
		serviceRadiusKm: 20,
		active: true,
		trades: [{ trade: 'electrical', licensedUntil: new Date('2099-01-01T00:00:00Z') }],
	});
}

async function postJob(siteId: number, trade = 'electrical') {
	const created = await call(createJob, '/api/jobs', {
		params: {},
		body: { siteId, trade, title: 'Lights out' },
	});
	return v.parse(Job, created.body).id;
}

async function quotingJobWithQuote() {
	const jobId = await postJob((await site()).id);
	const params = { id: String(jobId) };
	await call(moveJob, `/api/jobs/${jobId}/transition`, {
		params,
		body: { to: 'quoting', actor: 'user:ada' },
	});
	const quote = await call(addQuote, `/api/jobs/${jobId}/quotes`, {
		params,
		body: { vendorId: (await vendor()).id, amountCents: 12_500 },
	});
	return { jobId, params, quoteId: v.parse(Quote, quote.body).id };
}

test('POST /api/jobs answers 201 with a new job, and its times as ISO strings', async () => {
	const { id: siteId } = await site();
	const created = await call(createJob, '/api/jobs', {
		params: {},
		body: { siteId, trade: ' electrical ', title: 'Lights out' },
	});
	expect(created.status).toBe(201);
	expect(created.body).toMatchObject({
		siteId,
		trade: 'electrical',
		title: 'Lights out',
		state: 'new',
	});
	expect(created.body.createdAt).toMatch(/^\d{4}-\d\d-\d\dT/);
});

test('POST /api/jobs answers 400 per bad field and 404 for a missing site', async () => {
	const invalid = await call(createJob, '/api/jobs', {
		params: {},
		body: { siteId: 0, trade: '' },
	});
	expect(invalid.status).toBe(400);
	expect(Object.keys(invalid.body.fields).sort()).toEqual(['siteId', 'title', 'trade']);

	const missing = await call(createJob, '/api/jobs', {
		params: {},
		body: { siteId: 999_999, trade: 'electrical', title: 'Lights out' },
	});
	expect(missing).toEqual({ status: 404, body: { message: 'No site 999999' } });
});

test('POST /api/jobs takes an optional description and priority, and refuses an unknown priority', async () => {
	const { id: siteId } = await site();
	const body = {
		siteId,
		trade: 'electrical',
		title: 'Lights out',
		description: 'Whole floor',
		priority: 'urgent',
	};
	const created = await call(createJob, '/api/jobs', {
		params: {},
		body,
	});
	expect(created.body).toMatchObject({ description: 'Whole floor', priority: 'urgent' });

	const plain = await call(createJob, '/api/jobs', {
		params: {},
		body: { siteId, trade: 'electrical', title: 'Lights out' },
	});
	expect(plain.body).toMatchObject({ description: null, priority: null });

	const unknown = await call(createJob, '/api/jobs', {
		params: {},
		body: { ...body, priority: 'whenever' },
	});
	expect(unknown.status).toBe(400);
	expect(Object.keys(unknown.body.fields)).toEqual(['priority']);
});

test('GET /api/jobs filters by state, trade and site', async () => {
	const first = await site();
	const second = await site();
	const electrical = await postJob(first.id);
	const plumbing = await postJob(first.id, 'plumbing');
	const elsewhere = await postJob(second.id);
	await call(moveJob, '/', {
		params: { id: String(plumbing) },
		body: { to: 'quoting', actor: 'user:ada' },
	});

	const ids = async (query: string) =>
		(await call(listJobs, `/api/jobs?${query}`, { params: {} })).body.jobs.map(
			(job: { id: number }) => job.id,
		);
	expect(await ids('')).toEqual([elsewhere, plumbing, electrical]);
	expect(await ids('state=quoting')).toEqual([plumbing]);
	expect(await ids('trade=electrical')).toEqual([elsewhere, electrical]);
	expect(await ids(`siteId=${second.id}`)).toEqual([elsewhere]);
	expect(await ids(`trade=electrical&siteId=${first.id}`)).toEqual([electrical]);
});

test('GET /api/jobs lists the newest first and pages back with before and limit', async () => {
	const { id: siteId } = await site();
	const [oldest, middle, newest] = [
		await postJob(siteId),
		await postJob(siteId),
		await postJob(siteId),
	];

	const firstPage = await call(listJobs, '/api/jobs?limit=2', { params: {} });
	expect(firstPage.body.jobs.map((job: { id: number }) => job.id)).toEqual([newest, middle]);
	expect(firstPage.body.nextBefore).toBe(middle);

	const lastPage = await call(listJobs, `/api/jobs?limit=2&before=${middle}`, { params: {} });
	expect(lastPage.body.jobs.map((job: { id: number }) => job.id)).toEqual([oldest]);
	expect(lastPage.body.nextBefore).toBeNull();
});

test('GET /api/jobs answers 400 for an unknown state or a bad limit', async () => {
	const response = await call(listJobs, '/api/jobs?state=paused&limit=500', { params: {} });
	expect(response.status).toBe(400);
	expect(Object.keys(response.body.fields).sort()).toEqual(['limit', 'state']);
});

test('GET /api/jobs/:id answers with the job, its quotes, events and assignment, or 404', async () => {
	const { jobId, params, quoteId } = await quotingJobWithQuote();
	const detail = await call(jobDetail, `/api/jobs/${jobId}`, { params });
	expect(detail.status).toBe(200);
	expect(detail.body.job).toMatchObject({ id: jobId, state: 'quoting' });
	expect(detail.body.quotes.map((quote: { id: number }) => quote.id)).toEqual([quoteId]);
	expect(detail.body.events).toMatchObject([
		{ kind: 'transition', fromState: 'new', toState: 'quoting' },
	]);
	expect(detail.body.assignment).toBeNull();

	expect((await call(jobDetail, '/api/jobs/999999', { params: { id: '999999' } })).status).toBe(
		404,
	);
	expect((await call(jobDetail, '/api/jobs/abc', { params: { id: 'abc' } })).status).toBe(400);
});

test('POST /api/jobs/:id/transition answers 400, 404 and 409', async () => {
	const jobId = await postJob((await site()).id);
	const params = { id: String(jobId) };
	const move = (body: unknown, target = params) => call(moveJob, '/', { params: target, body });

	expect((await move({ to: 'paused', actor: 'ada' })).body.fields).toEqual({
		to: ['Choose a job state'],
		actor: ['Enter the actor as user:<id>'],
	});
	expect((await move({ to: 'quoting', actor: 'user:ada' }, { id: '999999' })).status).toBe(404);
	expect(await move({ to: 'completed', actor: 'user:ada' })).toEqual({
		status: 409,
		body: { message: `Job ${jobId} is new and cannot become completed` },
	});
	expect((await move({ to: 'quoting', actor: 'user:ada' })).body.state).toBe('quoting');
});

test('POST /api/jobs/:id/quotes answers 400, 404 and 409', async () => {
	const { params } = await quotingJobWithQuote();
	const add = (body: unknown, target = params) => call(addQuote, '/', { params: target, body });

	expect((await add({ vendorId: 'x', amountCents: -5 })).status).toBe(400);
	expect((await add({ vendorId: 999_999, amountCents: 100 })).status).toBe(404);
	expect(
		(await add({ vendorId: (await vendor()).id, amountCents: 100 }, { id: '999999' })).status,
	).toBe(404);
	const { vendorId } = (await call(jobDetail, '/', { params })).body.quotes[0];
	expect((await add({ vendorId, amountCents: 100 })).status).toBe(409);
});

async function proposeThroughTheAgent(params: { id: string }) {
	await call(queueAgentRun, '/', { params, body: {} });
	await runNext(handlers, systemClock);
}

test('POST /api/jobs/:id/agent queues one run and answers 202 with its task, then 409 once the job has moved on', async () => {
	const { params, quoteId } = await quotingJobWithQuote();
	const queued = await call(queueAgentRun, '/', { params, body: {} });
	expect(queued.status).toBe(202);
	const again = await call(queueAgentRun, '/', { params, body: {} });
	expect(again).toEqual(queued);

	expect(await runNext(handlers, systemClock)).toMatchObject({
		id: queued.body.taskId,
		status: 'done',
	});
	expect((await call(jobDetail, '/', { params })).body.job.proposedQuoteId).toBe(quoteId);

	expect((await call(queueAgentRun, '/', { params, body: {} })).status).toBe(409);
	const missing = await call(queueAgentRun, '/', { params: { id: '999999' }, body: {} });
	expect(missing.status).toBe(404);
	const badId = await call(queueAgentRun, '/', { params: { id: '-1' }, body: {} });
	expect(badId.status).toBe(400);
});

test('POST /api/quotes/:id/approve assigns once, then answers 409; bad input is 400 and a missing quote 404', async () => {
	const { params, quoteId } = await quotingJobWithQuote();
	await proposeThroughTheAgent(params);
	const approve = (body: unknown, id = String(quoteId)) =>
		call(approveQuote, '/', { params: { id }, body });

	expect((await approve({})).status).toBe(400);
	expect((await approve({ actor: 'user:bo' }, '999999')).status).toBe(404);
	const approved = await approve({ actor: 'user:bo' });
	expect(approved.status).toBe(200);
	expect(approved.body).toMatchObject({ quoteId });
	expect((await approve({ actor: 'user:bo' })).status).toBe(409);
});

test('POST /api/quotes/:id/reject sends the job back to quoting, then answers 409', async () => {
	const { params, quoteId } = await quotingJobWithQuote();
	await proposeThroughTheAgent(params);
	const reject = (body: unknown, id = String(quoteId)) =>
		call(rejectQuote, '/', { params: { id }, body });

	expect((await reject({ actor: 'nobody' })).status).toBe(400);
	expect((await reject({ actor: 'user:bo' }, '999999')).status).toBe(404);
	expect((await reject({ actor: 'user:bo' })).body).toMatchObject({
		id: quoteId,
		status: 'rejected',
	});
	expect((await call(jobDetail, '/', { params })).body.job.state).toBe('quoting');
	expect((await reject({ actor: 'user:bo' })).status).toBe(409);
});
