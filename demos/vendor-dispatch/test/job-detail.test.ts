import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { NotFoundError } from '../server/errors.ts';
import { getJobDetail } from '../server/job-detail.ts';
import { createJob, moveJob } from '../server/jobs.ts';
import { addQuote } from '../server/quotes.ts';
import { createSite } from '../server/sites.ts';
import { createVendor } from '../server/vendors.ts';

const clock = testClock();

test('a job detail names the site, and each quote its vendor and distance', async () => {
	const site = await createSite({ name: 'Old school', lat: 55.95, lng: -3.19 });
	const job = await createJob({ siteId: site.id, trade: 'roofing', title: 'Slates off' }, clock);
	const vendor = await createVendor({
		name: 'High roofs',
		lat: 55.96,
		lng: -3.19,
		serviceRadiusKm: 30,
		active: true,
		trades: [{ trade: 'roofing', licensedUntil: new Date('2027-01-01T00:00:00Z') }],
	});
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	await addQuote(job.id, { vendorId: vendor.id, amountCents: 45_000 }, clock);

	const detail = await getJobDetail(job.id);

	expect(detail.site).toEqual(site);
	expect(detail.quotes).toHaveLength(1);
	expect(detail.quotes[0]).toMatchObject({ vendorName: 'High roofs', amountCents: 45_000 });
	expect(detail.quotes[0]?.distanceKm).toBeCloseTo(1.11, 2);
});

test('a job that does not exist is not found', async () => {
	await expect(getJobDetail(999_999)).rejects.toThrow(NotFoundError);
});
