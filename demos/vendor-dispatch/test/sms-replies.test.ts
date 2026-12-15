import type { TransactionSql } from 'postgres';
import { beforeEach, expect, test } from 'vitest';
import type { SmsReply } from '../lib/sms.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { readAnswer, receiveSmsReply } from '../server/sms-replies.ts';

const clock = testClock();
const vendorWithOffer = 7;
const vendorWithoutOffer = 8;
const offeredJob = 41;

function assignmentAnswersDouble() {
	const calls: string[] = [];
	const openJob = (vendorId: number) => (vendorId === vendorWithOffer ? offeredJob : null);
	return {
		calls,
		confirmAssignment: async (_transaction: TransactionSql, vendorId: number) => {
			calls.push(`confirm ${vendorId}`);
			return openJob(vendorId);
		},
		declineAssignment: async (_transaction: TransactionSql, vendorId: number) => {
			calls.push(`decline ${vendorId}`);
			return openJob(vendorId);
		},
	};
}

function smsReply(id: string, from: string, text: string): SmsReply {
	return { type: 'message.received', data: { id, from, text } };
}

async function recordedReplies() {
	return await sql`select message_id, vendor_id, job_id, outcome from sms_replies order by message_id`;
}

beforeEach(async () => {
	await sql`
		insert into vendor_phones (phone, vendor_id)
		values ('+447700900007', ${vendorWithOffer}), ('+447700900008', ${vendorWithoutOffer})
	`;
});

test('yes and no are read whatever their case and surrounding whitespace', () => {
	expect(['YES', ' yes ', 'Yes\n', '\tyEs'].map(readAnswer)).toEqual(['confirm', 'confirm', 'confirm', 'confirm']);
	expect(['NO', ' no', 'No \n'].map(readAnswer)).toEqual(['decline', 'decline', 'decline']);
	expect(['yes please', 'Y', '', 'maybe'].map(readAnswer)).toEqual([null, null, null, null]);
});

test('a YES from a vendor with an open offer confirms the assignment and records the reply', async () => {
	const answers = assignmentAnswersDouble();
	await receiveSmsReply(smsReply('msg-1', '+447700900007', ' Yes '), clock, answers);
	expect(answers.calls).toEqual(['confirm 7']);
	expect(await recordedReplies()).toEqual([{ messageId: 'msg-1', vendorId: 7, jobId: 41, outcome: 'confirmed' }]);
});

test('a NO declines the assignment', async () => {
	const answers = assignmentAnswersDouble();
	await receiveSmsReply(smsReply('msg-2', '+447700900007', 'no'), clock, answers);
	expect(answers.calls).toEqual(['decline 7']);
	expect(await recordedReplies()).toEqual([{ messageId: 'msg-2', vendorId: 7, jobId: 41, outcome: 'declined' }]);
});

test('a YES from a vendor with nothing waiting is recorded as having no open offer', async () => {
	const answers = assignmentAnswersDouble();
	await receiveSmsReply(smsReply('msg-3', '+447700900008', 'YES'), clock, answers);
	expect(await recordedReplies()).toEqual([{ messageId: 'msg-3', vendorId: 8, jobId: null, outcome: 'no_open_offer' }]);
});

test('a reply from an unknown number is recorded and changes nothing', async () => {
	const answers = assignmentAnswersDouble();
	await receiveSmsReply(smsReply('msg-4', '+15550000000', 'YES'), clock, answers);
	expect(answers.calls).toEqual([]);
	expect(await recordedReplies()).toEqual([
		{ messageId: 'msg-4', vendorId: null, jobId: null, outcome: 'unknown_number' },
	]);
});

test('a reply that is neither yes nor no is recorded and changes nothing', async () => {
	const answers = assignmentAnswersDouble();
	await receiveSmsReply(smsReply('msg-5', '+447700900007', 'can I come Tuesday instead?'), clock, answers);
	expect(answers.calls).toEqual([]);
	expect(await recordedReplies()).toEqual([{ messageId: 'msg-5', vendorId: 7, jobId: null, outcome: 'unreadable' }]);
});

test('the same message delivered twice confirms once', async () => {
	const answers = assignmentAnswersDouble();
	await receiveSmsReply(smsReply('msg-6', '+447700900007', 'yes'), clock, answers);
	await receiveSmsReply(smsReply('msg-6', '+447700900007', 'yes'), clock, answers);
	expect(answers.calls).toEqual(['confirm 7']);
	expect(await recordedReplies()).toHaveLength(1);
});
