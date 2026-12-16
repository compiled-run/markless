import { type Clock, systemClock, testClock } from '../../../server/clock.ts';
import { sql } from '../../../server/db.ts';
import { seed } from '../../../server/seed/seed.ts';

export const awaitingApproval = 'Loading bay lights flicker';
export const quoting = 'Dripping tap in the kitchen';

export async function seedJobs() {
	await seedWith(testClock());
}

export async function seedAtTheRealTime() {
	await seedWith(systemClock);
}

export async function jobId(title: string): Promise<number> {
	const [job] = await sql<{ id: number }[]>`select id from jobs where title = ${title}`;
	if (!job) throw new Error(`No seeded job is called ${title}`);
	return job.id;
}

export async function jobPath(title: string): Promise<string> {
	return `/jobs/${await jobId(title)}`;
}

async function seedWith(clock: Clock) {
	await sql`insert into trade_codes (code, trade) values ('PLMB', 'plumbing')`;
	await seed(clock);
}
