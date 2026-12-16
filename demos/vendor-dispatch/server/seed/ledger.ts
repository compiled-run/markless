import { type Clock, daysFrom } from '../clock.ts';
import { invoiceFollowUpDays, recordInvoice, recordPayment } from '../ledger/ledger.ts';
import type { SeededJobs } from './jobs.ts';

export async function seedLedger(jobs: SeededJobs, clock: Clock): Promise<void> {
	const invoicedEarlier = daysFrom(clock, -(invoiceFollowUpDays + 1));
	const earlierClock: Clock = { now: () => invoicedEarlier };
	const radiatorInvoice = { amountCents: 27_500, memo: 'Radiator valve' };
	await recordInvoice(jobs.completedJobId, radiatorInvoice, earlierClock);
	await recordPayment(jobs.completedJobId, { amountCents: 10_000, memo: 'Part payment' }, clock);

	await recordInvoice(jobs.inProgressJobId, { amountCents: 27_500, memo: 'Leak repair' }, clock);
}
