import type { Clock } from './clock.ts';
import { invoiceFollowUpDays, recordInvoice, recordPayment } from './ledger.ts';
import type { SeededJobs } from './seed-jobs.ts';

const dayInMilliseconds = 24 * 60 * 60 * 1000;

export async function seedLedger(jobs: SeededJobs, clock: Clock): Promise<void> {
	const invoicedEarlier = clockAt(clock, -(invoiceFollowUpDays + 1));
	await recordInvoice(invoicedEarlier, jobs.completedJobId, {
		amountCents: 27_500,
		memo: 'Radiator valve',
	});
	await recordPayment(clock, jobs.completedJobId, { amountCents: 10_000, memo: 'Part payment' });

	await recordInvoice(clock, jobs.inProgressJobId, { amountCents: 27_500, memo: 'Leak repair' });
}

function clockAt(clock: Clock, days: number): Clock {
	const moment = new Date(clock.now().getTime() + days * dayInMilliseconds);
	return { now: () => moment };
}
