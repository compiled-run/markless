import type { Clock } from '../clock.ts';
import { seedJobs } from './jobs.ts';
import { seedLedger } from './ledger.ts';
import { seedVendors } from './vendors.ts';
import { seedWorkOrders } from './work-orders.ts';

export async function seed(clock: Clock): Promise<void> {
	const vendors = await seedVendors(clock);
	const jobs = await seedJobs(vendors, clock);
	await seedLedger(jobs, clock);
	await seedWorkOrders(clock);
}
