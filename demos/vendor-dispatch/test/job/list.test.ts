import { expect, test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { createJob, listJobs } from '../../server/jobs/jobs.ts';
import { createSite } from '../../server/sites.ts';

const clock = testClock();

test('each listed job names its site', async () => {
	const site = await createSite({ name: 'Depot', lat: 51.5, lng: -0.1 });
	await createJob({ siteId: site.id, trade: 'roofing', title: 'Slates off' }, clock);

	const { jobs } = await listJobs({ limit: 20 });

	expect(jobs.map((job) => job.siteName)).toEqual(['Depot']);
});
