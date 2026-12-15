import { testClock } from '../../../server/clock.ts';
import { sql } from '../../../server/db.ts';
import { seed } from '../../../server/seed.ts';

export const awaitingApproval = 'Loading bay lights flicker';
export const quoting = 'Dripping tap in the kitchen';

export async function seedJobs() {
	await seed(testClock());
}

export async function jobId(title: string): Promise<number> {
	const [job] = await sql<{ id: number }[]>`select id from jobs where title = ${title}`;
	if (!job) throw new Error(`No seeded job is called ${title}`);
	return job.id;
}

export async function jobPath(title: string): Promise<string> {
	return `/jobs/${await jobId(title)}`;
}
