import type { TransactionSql } from 'postgres';
import type { SmsMessage } from '../lib/sms.ts';
import type { Clock } from './clock.ts';
import { hasState, type Job, transition } from './jobs.ts';

const actor = 'webhook:sms';

export async function confirmAssignment(
	transaction: TransactionSql,
	vendorId: number,
	message: SmsMessage,
	clock: Clock,
): Promise<number | null> {
	const job = await openOffer(transaction, vendorId);
	if (!job) return null;

	await transition(transaction, job, 'in_progress', actor, clock, evidence(vendorId, message));
	return job.id;
}

export async function declineAssignment(
	transaction: TransactionSql,
	vendorId: number,
	message: SmsMessage,
	clock: Clock,
): Promise<number | null> {
	const job = await openOffer(transaction, vendorId);
	if (!job) return null;

	await transition(transaction, job, 'cancelled', actor, clock, evidence(vendorId, message));
	return job.id;
}

async function openOffer(
	transaction: TransactionSql,
	vendorId: number,
): Promise<Job<'assigned'> | undefined> {
	const offers = await transaction<Job[]>`
		select jobs.*
		from jobs
		join assignments on assignments.job_id = jobs.id
		where assignments.vendor_id = ${vendorId} and jobs.state = 'assigned'
		order by assignments.id
		limit 1
	`;
	const job = offers.at(0);
	if (!job || !hasState(job, 'assigned')) return undefined;
	return job;
}

function evidence(vendorId: number, message: SmsMessage) {
	return { vendorId, messageId: message.id, text: message.text };
}
