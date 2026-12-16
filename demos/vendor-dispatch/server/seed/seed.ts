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

if (import.meta.main) {
	const { sql } = await import('../db.ts');
	const { systemClock } = await import('../clock.ts');
	await seed(systemClock);
	const counts = await sql<{ state: string; jobs: number }[]>`
		select state, count(*) as jobs
		from jobs
		group by state
		order by state
	`;
	console.log(counts.map((row) => `${row.state}: ${row.jobs}`).join('\n'));
	await sql.end();
}
