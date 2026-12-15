import { createHash, timingSafeEqual } from 'node:crypto';
import type { TransactionSql } from 'postgres';
import type { SmsReply } from '../lib/sms.ts';
import type { Clock } from './clock.ts';
import { handleOnce } from './webhooks.ts';

export type Answer = 'confirm' | 'decline';

export type Outcome = 'confirmed' | 'declined' | 'no_open_offer' | 'unknown_number' | 'unreadable';

export type AssignmentAnswers = {
	confirmAssignment(transaction: TransactionSql, vendorId: number): Promise<number | null>;
	declineAssignment(transaction: TransactionSql, vendorId: number): Promise<number | null>;
};

export function hasSmsSecret(headers: Headers): boolean {
	const expected = process.env.SMS_WEBHOOK_SECRET;
	if (!expected) throw new Error('SMS_WEBHOOK_SECRET is not set');
	const given = headers.get('x-webhook-secret') ?? '';
	return timingSafeEqual(sha256(given), sha256(expected));
}

function sha256(value: string) {
	return createHash('sha256').update(value).digest();
}

export function readAnswer(text: string): Answer | null {
	const word = text.trim().toLowerCase();
	if (word === 'yes') return 'confirm';
	if (word === 'no') return 'decline';
	return null;
}

export async function receiveSmsReply(reply: SmsReply, clock: Clock, answers: AssignmentAnswers): Promise<void> {
	const message = reply.data;
	await handleOnce('sms', message.id, clock, async (transaction) => {
		const [vendor] = await transaction<{ vendorId: number }[]>`
			select vendor_id from vendor_phones where phone = ${message.from}
		`;
		const vendorId = vendor?.vendorId ?? null;
		const { outcome, jobId } = await applyAnswer(transaction, vendorId, readAnswer(message.text), answers);
		await transaction`
			insert into sms_replies (message_id, from_phone, body, vendor_id, job_id, outcome, received_at)
			values (${message.id}, ${message.from}, ${message.text}, ${vendorId}, ${jobId}, ${outcome}, ${clock.now()})
		`;
	});
}

async function applyAnswer(
	transaction: TransactionSql,
	vendorId: number | null,
	answer: Answer | null,
	answers: AssignmentAnswers,
): Promise<{ outcome: Outcome; jobId: number | null }> {
	if (vendorId === null) return { outcome: 'unknown_number', jobId: null };
	if (answer === null) return { outcome: 'unreadable', jobId: null };
	const jobId =
		answer === 'confirm'
			? await answers.confirmAssignment(transaction, vendorId)
			: await answers.declineAssignment(transaction, vendorId);
	if (jobId === null) return { outcome: 'no_open_offer', jobId };
	return { outcome: answer === 'confirm' ? 'confirmed' : 'declined', jobId };
}
