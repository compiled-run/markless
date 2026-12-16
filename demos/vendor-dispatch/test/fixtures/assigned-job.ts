import { runAgent } from '../../server/agent/agent.ts';
import { approveQuote } from '../../server/quotes/approvals.ts';
import type { Clock } from '../../server/clock.ts';
import { createJob, moveJob } from '../../server/jobs/jobs.ts';
import { addQuote } from '../../server/quotes/quotes.ts';
import { createSite } from '../../server/sites.ts';
import { addVendorPhone, createVendor } from '../../server/vendors.ts';

export async function assignedJob(clock: Clock, vendorPhone: string) {
	const site = await createSite({ name: 'Library', lat: 53.8, lng: -1.55 });
	const vendor = await createVendor({
		name: 'Warm Heating',
		lat: 53.81,
		lng: -1.55,
		serviceRadiusKm: 15,
		active: true,
		trades: [{ trade: 'heating', licensedUntil: new Date('2027-01-01T00:00:00Z') }],
	});
	await addVendorPhone(vendor.id, vendorPhone);

	const job = await createJob(
		{ siteId: site.id, trade: 'heating', title: 'Radiators cold' },
		clock,
	);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	const quote = await addQuote(job.id, { vendorId: vendor.id, amountCents: 30_000 }, clock);
	await runAgent(job.id, clock);
	await approveQuote(quote.id, 'user:bo', clock);
	return { jobId: job.id, vendorId: vendor.id };
}
