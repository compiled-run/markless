import { testClock } from '../../server/clock.ts';
import { createJob as createRealJob } from '../../server/jobs/jobs.ts';
import { createSite } from '../../server/sites.ts';

export async function createJob(): Promise<number> {
	const site = await createSite({ name: 'Riverside works', lat: 52.2, lng: 0.12 });
	const job = await createRealJob(
		{ siteId: site.id, trade: 'plumbing', title: 'Leaking pipe' },
		testClock(),
	);
	return job.id;
}
