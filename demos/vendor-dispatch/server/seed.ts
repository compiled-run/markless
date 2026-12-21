import type { Clock } from './clock.ts';
import { seedJobs } from './seed-jobs.ts';
import { seedLedger } from './seed-ledger.ts';
import { seedVendors } from './seed-vendors.ts';
import { seedWorkOrders } from './seed-work-orders.ts';

export async function seed(clock: Clock): Promise<void> {
	const vendors = await seedVendors(clock);
	const jobs = await seedJobs(vendors, clock);
	await seedLedger(jobs, clock);
	await seedWorkOrders(clock);
}
