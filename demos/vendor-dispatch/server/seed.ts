import type { Clock } from './clock.ts';
import { seedJobs } from './seed-jobs.ts';
import { seedLedger } from './seed-ledger.ts';
import { seedWorkOrders } from './seed-work-orders.ts';

export async function seed(clock: Clock): Promise<void> {
	const jobs = await seedJobs(clock);
	await seedLedger(jobs, clock);
	await seedWorkOrders(clock);
}
