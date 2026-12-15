import type { EndpointHttpContext } from '@markless/router';
import { expect, test } from 'vitest';
import listJobs from '../api/jobs.get.ts';
import createJob from '../api/jobs.post.ts';
import jobDetail from '../api/jobs/[id].get.ts';
import addQuote from '../api/jobs/[id]/quotes.post.ts';
import moveJob from '../api/jobs/[id]/transition.post.ts';
import approveQuote from '../api/quotes/[id]/approve.post.ts';
import createSite from '../api/sites.post.ts';
import { createSite as insertSite } from '../server/sites.ts';
import { apiContext } from './support/api.ts';

type Handler = (http: EndpointHttpContext<{ id: string }>) => Promise<Response>;

const tooLargeId = '9223372036854775808';

async function send(handler: Handler, path: string, body?: string, id = '1') {
	const init = body === undefined ? {} : { method: 'POST', body };
	const request = new Request(`http://localhost${path}`, init);
	const response = await handler(apiContext(request, { id }));
	return { status: response.status, body: await response.json() };
}

async function postJob(fields: Record<string, unknown>) {
	const site = await insertSite({ name: 'Yard', lat: 51, lng: 0 });
	const job = { siteId: site.id, trade: 'roofing', title: 'Leak', ...fields };
	return await send(createJob, '/api/jobs', JSON.stringify(job));
}

test('a title over 200 characters is refused with a field message', async () => {
	const answer = await postJob({ title: 'x'.repeat(201) });
	expect(answer).toEqual({
		status: 400,
		body: {
			message: 'Some fields need correcting',
			fields: { title: ['Keep it to 200 characters'] },
		},
	});
	expect((await postJob({ title: 'x'.repeat(200) })).status).toBe(201);
});

test('NUL and other control characters are refused in text, but a description keeps its line breaks', async () => {
	expect((await postJob({ title: 'Leak\u0000' })).body.fields).toEqual({
		title: ['Remove the control characters'],
	});
	expect((await postJob({ title: 'Leak\u001b[31m' })).status).toBe(400);
	expect((await postJob({ description: 'Roof\nand gutter' })).status).toBe(201);
	const siteName = JSON.stringify({ name: 'Yard\u0000', lat: 1, lng: 1 });
	expect((await send(createSite, '/api/sites', siteName)).body.fields).toEqual({
		name: ['Remove the control characters'],
	});
});

test('a trade must be one of the known trades', async () => {
	const answer = await postJob({ trade: 'ct-test' });
	expect(answer.body.fields).toEqual({
		trade: ['Choose one of plumbing, electrical, heating, roofing, locksmith, glazing'],
	});
});

test('ids and amounts beyond the largest exact integer are refused before the database sees them', async () => {
	const tooLarge = `Enter a whole number no larger than ${Number.MAX_SAFE_INTEGER}`;
	expect((await send(jobDetail, `/api/jobs/${tooLargeId}`, undefined, tooLargeId)).body).toEqual({
		message: 'Some fields need correcting',
		fields: { id: [tooLarge] },
	});
	expect((await postJob({ siteId: 1e20 })).body.fields).toEqual({ siteId: [tooLarge] });
	const quote = JSON.stringify({ vendorId: 2 ** 63, amountCents: 100 });
	expect((await send(addQuote, '/api/jobs/1/quotes', quote)).body.fields).toEqual({
		vendorId: [tooLarge],
	});
	const approval = JSON.stringify({ actor: 'user:ada' });
	expect((await send(approveQuote, '/', approval, '9'.repeat(400))).status).toBe(400);
	expect((await send(listJobs, `/api/jobs?before=${tooLargeId}`)).body.fields).toEqual({
		before: [tooLarge],
	});
	expect((await send(listJobs, '/api/jobs?siteId=99999999999999999999')).status).toBe(400);
});

test('an actor with a NUL, or longer than 100 characters, is refused', async () => {
	const move = (actor: string) => send(moveJob, '/', JSON.stringify({ to: 'cancelled', actor }));
	expect((await move('user:ada\u0000')).body.fields).toEqual({
		actor: ['Enter the actor as user:<id>'],
	});
	expect((await move(`user:${'a'.repeat(100)}`)).body.fields).toEqual({
		actor: ['Keep the actor to 100 characters'],
	});
});

test('unknown and repeated query keys are refused by name', async () => {
	expect((await send(listJobs, '/api/jobs?colour=red')).body).toEqual({
		message: 'Some fields need correcting',
		fields: { colour: ['Ask only for state, trade, siteId, before, limit'] },
	});
	expect((await send(listJobs, '/api/jobs?state=new&state=quoting')).body.fields).toEqual({
		state: ['Give this only once'],
	});
	expect((await send(listJobs, '/api/jobs?trade=%00')).status).toBe(400);
});

test('a body that is not a JSON object is refused as a whole, and a missing field by its own message', async () => {
	const whole = { message: 'Send the body as a JSON object', fields: {} };
	expect((await send(createJob, '/api/jobs', 'not json')).body).toEqual(whole);
	expect((await send(createJob, '/api/jobs', '[1, 2]')).body).toEqual(whole);
	expect((await send(createJob, '/api/jobs', 'null')).body).toEqual(whole);
	const missingTitle = await send(createJob, '/api/jobs', '{"siteId":1,"trade":"roofing"}');
	expect(missingTitle.body.fields).toEqual({ title: ['Enter a title'] });
});
