import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { createSite } from '../../server/sites.ts';

export async function createJob(): Promise<number> {
	const createdAt = testClock().now();
	const site = await createSite({ name: 'Riverside works', lat: 52.2, lng: 0.12 });
	const [job] = await sql<{ id: number }[]>`
		insert into jobs (site_id, trade, title, created_at, updated_at)
		values (${site.id}, 'plumbing', 'Leaking pipe', ${createdAt}, ${createdAt})
		returning id
	`;
	return job.id;
}
