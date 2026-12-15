import * as v from 'valibot';
import { expect, test } from 'vitest';
import runAgent from '../api/jobs/[id]/agent.post.ts';
import createInvoice from '../api/jobs/[id]/invoices.post.ts';
import approve from '../api/quotes/[id]/approve.post.ts';
import { ErrorBody } from '../lib/validate.ts';
import { sql } from '../server/db.ts';
import { createJob } from './fixtures/create-job.ts';
import { apiContext } from './support/api.ts';

const jobPage = 'http://localhost/jobs/7?from=list';

function formPost(path: string, fields: Record<string, string>, referrer = jobPage) {
	return new Request(`http://localhost${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded', referer: referrer },
		body: new URLSearchParams(fields).toString(),
	});
}

test('a form post records an amount in pounds and goes back to the page it came from', async () => {
	const jobId = await createJob();
	const path = `/api/jobs/${jobId}/invoices`;

	const request = formPost(path, { amount: '120.5', memo: '' });
	const response = await createInvoice(apiContext(request, { id: String(jobId) }));

	expect(response.status).toBe(303);
	expect(response.headers.get('location')).toBe('/jobs/7?from=list');
	const entries = await sql`select amount_cents, memo from ledger_entries`;
	expect(entries).toEqual([{ amountCents: 12_050, memo: null }]);
});

test('a form post from another site goes back to the jobs list, not to that site', async () => {
	const jobId = await createJob();
	const path = `/api/jobs/${jobId}/invoices`;

	const request = formPost(path, { amount: '1' }, 'https://elsewhere.example/page');
	const response = await createInvoice(apiContext(request, { id: String(jobId) }));

	expect(response.headers.get('location')).toBe('/');
});

test('a form post with a bad amount answers 400 naming the field', async () => {
	const jobId = await createJob();
	const path = `/api/jobs/${jobId}/invoices`;

	for (const amount of ['', 'ten', '1.234', '-5', '0']) {
		const request = formPost(path, { amount });
		const response = await createInvoice(apiContext(request, { id: String(jobId) }));
		expect(response.status).toBe(400);
		const body = v.parse(ErrorBody, await response.json());
		expect(Object.keys(body.fields ?? {})).toEqual(['amount']);
	}
});

test('a refused form post still answers with its reason', async () => {
	const jobId = await createJob();

	const agent = formPost(`/api/jobs/${jobId}/agent`, {});
	const refused = await runAgent(apiContext(agent, { id: String(jobId) }));
	expect(refused.status).toBe(409);

	const decision = formPost('/api/quotes/999999/approve', { actor: 'user:dispatcher' });
	const missing = await approve(apiContext(decision, { id: '999999' }));
	expect(missing.status).toBe(404);
});
