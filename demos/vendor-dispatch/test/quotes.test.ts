import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { ConflictError, NotFoundError } from '../server/errors.ts';
import { createJob, moveJob } from '../server/jobs/jobs.ts';
import { addQuote, listQuotes } from '../server/quotes/quotes.ts';
import { createSite } from '../server/sites.ts';
import { createVendor } from '../server/vendors.ts';

const clock = testClock();

async function jobAndVendor() {
	const site = await createSite({ name: 'Old school', lat: 55.95, lng: -3.19 });
	const job = await createJob({ siteId: site.id, trade: 'roofing', title: 'Slates off' }, clock);
	const vendor = await createVendor({
		name: 'High roofs',
		lat: 55.96,
		lng: -3.2,
		serviceRadiusKm: 30,
		active: true,
		trades: [{ trade: 'roofing', licensedUntil: new Date('2027-01-01T00:00:00Z') }],
	});
	return { job, vendor };
}

test('a quote for a job that is quoting is stored as pending', async () => {
	const { job, vendor } = await jobAndVendor();
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	const quote = await addQuote(job.id, { vendorId: vendor.id, amountCents: 45_000 }, clock);
	expect(quote).toMatchObject({
		jobId: job.id,
		vendorId: vendor.id,
		amountCents: 45_000,
		status: 'pending',
	});
	expect(await listQuotes(job.id)).toEqual([quote]);
});

test('a job that is not quoting refuses quotes', async () => {
	const { job, vendor } = await jobAndVendor();
	const adding = addQuote(job.id, { vendorId: vendor.id, amountCents: 45_000 }, clock);
	await expect(adding).rejects.toThrow(ConflictError);
	await expect(adding).rejects.toThrow(`Job ${job.id} is new, so it is not taking quotes`);
});

test('a second quote from the same vendor is a conflict', async () => {
	const { job, vendor } = await jobAndVendor();
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	await addQuote(job.id, { vendorId: vendor.id, amountCents: 45_000 }, clock);
	await expect(
		addQuote(job.id, { vendorId: vendor.id, amountCents: 40_000 }, clock),
	).rejects.toThrow(ConflictError);
});

test('an unknown job or vendor is not found', async () => {
	const { job, vendor } = await jobAndVendor();
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	await expect(
		addQuote(job.id + 1000, { vendorId: vendor.id, amountCents: 100 }, clock),
	).rejects.toThrow(NotFoundError);
	await expect(
		addQuote(job.id, { vendorId: vendor.id + 1000, amountCents: 100 }, clock),
	).rejects.toThrow(NotFoundError);
});

test('the database refuses a quote of zero', async () => {
	const { job, vendor } = await jobAndVendor();
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	await expect(
		addQuote(job.id, { vendorId: vendor.id, amountCents: 0 }, clock),
	).rejects.toMatchObject({
		code: '23514',
		constraint_name: 'quotes_amount_cents_check',
	});
});
