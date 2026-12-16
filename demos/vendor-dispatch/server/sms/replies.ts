import { createHash, timingSafeEqual } from 'node:crypto';
import type { TransactionSql } from 'postgres';
import type { SmsMessage, SmsReply } from '../../lib/sms.ts';
import { confirmAssignment, declineAssignment } from '../quotes/assignments.ts';
import type { Clock } from '../clock.ts';
import { handleOnce } from './webhooks.ts';

export type Answer = 'confirm' | 'decline';

export type Outcome = 'confirmed' | 'declined' | 'no_open_offer' | 'unknown_number' | 'unreadable';

type AppliedAnswer = { outcome: Outcome; jobId: number | null };

export async function receiveSmsReply(reply: SmsReply, clock: Clock): Promise<void> {
	const message = reply.data;
	await handleOnce('sms', message.id, clock, async (transaction) => {
		const vendors = await transaction<{ vendorId: number }[]>`
			select vendor_id
			from vendor_phones
			where phone = ${message.from}
		`;
		const vendorId = vendors.at(0)?.vendorId ?? null;
		const { outcome, jobId } = await applyAnswer(transaction, vendorId, message, clock);
		await transaction`
			insert into sms_replies
				(message_id, from_phone, body, vendor_id, job_id, outcome, received_at)
			values (
				${message.id},
				${message.from},
				${message.text},
				${vendorId},
				${jobId},
				${outcome},
				${clock.now()}
			)
		`;
	});
}

export function hasSmsSecret(headers: Headers): boolean {
	const expected = process.env.SMS_WEBHOOK_SECRET;
	if (!expected) throw new Error('SMS_WEBHOOK_SECRET is not set');
	const given = headers.get('x-webhook-secret') ?? '';
	return timingSafeEqual(sha256(given), sha256(expected));
}

export function readAnswer(text: string): Answer | null {
	const word = text.trim().toLowerCase();
	if (word === 'yes') return 'confirm';
	if (word === 'no') return 'decline';
	return null;
}

async function applyAnswer(
	transaction: TransactionSql,
	vendorId: number | null,
	message: SmsMessage,
	clock: Clock,
): Promise<AppliedAnswer> {
	if (vendorId === null) return { outcome: 'unknown_number', jobId: null };
	const answer = readAnswer(message.text);
	if (answer === null) return { outcome: 'unreadable', jobId: null };

	if (answer === 'confirm') {
		const jobId = await confirmAssignment(transaction, vendorId, message, clock);
		return { outcome: jobId === null ? 'no_open_offer' : 'confirmed', jobId };
	}
	const jobId = await declineAssignment(transaction, vendorId, message, clock);
	return { outcome: jobId === null ? 'no_open_offer' : 'declined', jobId };
}

function sha256(value: string): Buffer {
	return createHash('sha256').update(value).digest();
}
