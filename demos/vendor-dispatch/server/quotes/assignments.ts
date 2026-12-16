import type { ISql, TransactionSql } from 'postgres';
import type { Job } from '../../lib/jobs/jobs.ts';
import type { Assignment } from '../../lib/quotes/quotes.ts';
import type { SmsMessage } from '../../lib/sms.ts';
import type { Clock } from '../clock.ts';
import { sql } from '../db.ts';
import { ConflictError } from '../errors.ts';
import { hasState, transition } from '../jobs/jobs.ts';

type Offer = { assignmentId: number; job: Job<'assigned'> };

const actor = 'webhook:sms';

export async function getAssignment(
	jobId: number,
	database: ISql = sql,
): Promise<Assignment | null> {
	const [assignment] = await database<Assignment[]>`
		select *
		from assignments
		where job_id = ${jobId} and status <> 'declined'
	`;
	return assignment ?? null;
}

export async function confirmAssignment(
	transaction: TransactionSql,
	vendorId: number,
	message: SmsMessage,
	clock: Clock,
): Promise<number | null> {
	const offer = await openOffer(transaction, vendorId);
	if (!offer) return null;

	const reply = evidence(vendorId, message);
	await answerOffer(transaction, offer.assignmentId, 'confirmed');
	await transition(transaction, offer.job, 'in_progress', actor, clock, reply);
	return offer.job.id;
}

export async function declineAssignment(
	transaction: TransactionSql,
	vendorId: number,
	message: SmsMessage,
	clock: Clock,
): Promise<number | null> {
	const offer = await openOffer(transaction, vendorId);
	if (!offer) return null;

	const reply = evidence(vendorId, message);
	await answerOffer(transaction, offer.assignmentId, 'declined');
	await transition(transaction, offer.job, 'quoting', actor, clock, reply);
	return offer.job.id;
}

async function openOffer(
	transaction: TransactionSql,
	vendorId: number,
): Promise<Offer | undefined> {
	const offers = await transaction<(Job & { assignmentId: number })[]>`
		select jobs.*, assignments.id as assignment_id
		from assignments
		join jobs on jobs.id = assignments.job_id
		where assignments.vendor_id = ${vendorId}
			and assignments.status = 'offered'
			and jobs.state = 'assigned'
		order by assignments.id
		limit 1
	`;
	const row = offers.at(0);
	if (!row) return undefined;

	const { assignmentId, ...job } = row;
	if (!hasState(job, 'assigned')) return undefined;
	return { assignmentId, job };
}

async function answerOffer(
	transaction: TransactionSql,
	assignmentId: number,
	status: 'confirmed' | 'declined',
): Promise<void> {
	const answered = await transaction`
		update assignments
		set status = ${status}
		where id = ${assignmentId} and status = 'offered'
		returning id
	`;
	if (answered.length === 0) {
		throw new ConflictError(`Assignment ${assignmentId} was already answered`);
	}
}

function evidence(vendorId: number, message: SmsMessage) {
	return { vendorId, messageId: message.id, text: message.text };
}
