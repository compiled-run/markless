import { expect, test } from 'vitest';
import createInvoice from '../api/jobs/[id]/invoices.post.ts';
import addQuote from '../api/jobs/[id]/quotes.post.ts';
import { largestCents } from '../lib/fields.ts';
import { testClock } from '../server/clock.ts';
import { createJob, moveJob } from '../server/jobs/jobs.ts';
import { createSite } from '../server/sites.ts';
import { createVendor } from '../server/vendors.ts';
import { apiContext } from './support/api.ts';

const clock = testClock();
const tooLarge = { amountCents: ['Enter an amount no larger than £10,000,000.00'] };

async function quotingJob() {
	const site = await createSite({ name: 'Works', lat: 51, lng: 0 });
	const job = await createJob({ siteId: site.id, trade: 'glazing', title: 'Pane' }, clock);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	return job.id;
}

async function glazier(name: string) {
	const licence = { trade: 'glazing', licensedUntil: new Date('2099-01-01T00:00:00Z') } as const;
	const fields = { lat: 51, lng: 0, serviceRadiusKm: 10, active: true, trades: [licence] };
	return (await createVendor({ name, ...fields })).id;
}

async function post(route: typeof addQuote, jobId: number, body: object) {
	const request = new Request('http://localhost/', {
		method: 'POST',
		body: JSON.stringify(body),
	});
	const response = await route(apiContext(request, { id: String(jobId) }));
	return { status: response.status, body: await response.json() };
}

test('a quote of exactly £10,000,000.00 is stored, and one cent more is refused', async () => {
	const jobId = await quotingJob();
	const largest = { vendorId: await glazier('Clear'), amountCents: largestCents };
	expect(await post(addQuote, jobId, largest)).toMatchObject({
		status: 201,
		body: { amountCents: largestCents },
	});

	const over = { vendorId: await glazier('Bright'), amountCents: largestCents + 1 };
	expect((await post(addQuote, jobId, over)).body.fields).toEqual(tooLarge);
});

test('an amount past the largest exact integer is refused, never rounded', async () => {
	const jobId = await quotingJob();
	const unsafe = { vendorId: await glazier('Pane'), amountCents: Number.MAX_SAFE_INTEGER + 2 };
	expect((await post(addQuote, jobId, unsafe)).body.fields).toEqual({
		amountCents: ['Enter whole cents', ...tooLarge.amountCents],
	});
});

test('a ledger entry has the same ceiling', async () => {
	const jobId = await quotingJob();
	expect((await post(createInvoice, jobId, { amountCents: largestCents })).status).toBe(201);
	const over = await post(createInvoice, jobId, { amountCents: largestCents + 1 });
	expect(over.body.fields).toEqual(tooLarge);
});
