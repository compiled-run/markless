import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { createJob, listJobs } from '../server/jobs.ts';
import { createSite } from '../server/sites.ts';
import { listTrades } from '../server/trades.ts';
import { createVendor } from '../server/vendors.ts';

const clock = testClock();

test('the trades are every trade a vendor offers or a job asks for, once each, in order', async () => {
	const site = await createSite({ name: 'Depot', lat: 51.5, lng: -0.1 });
	await createJob({ siteId: site.id, trade: 'roofing', title: 'Slates off' }, clock);
	await createJob({ siteId: site.id, trade: 'plumbing', title: 'Leak' }, clock);
	await createVendor({
		name: 'Pipes',
		lat: 51.5,
		lng: -0.1,
		serviceRadiusKm: 10,
		active: true,
		trades: [{ trade: 'plumbing', licensedUntil: new Date('2027-01-01T00:00:00Z') }],
	});

	expect(await listTrades()).toEqual(['plumbing', 'roofing']);
});

test('each listed job names its site', async () => {
	const site = await createSite({ name: 'Depot', lat: 51.5, lng: -0.1 });
	await createJob({ siteId: site.id, trade: 'roofing', title: 'Slates off' }, clock);

	const { jobs } = await listJobs({ limit: 20 });

	expect(jobs.map((job) => job.siteName)).toEqual(['Depot']);
});
