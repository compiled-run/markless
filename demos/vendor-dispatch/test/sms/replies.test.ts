import { expect, test } from 'vitest';
import type { SmsReply } from '../../lib/sms.ts';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { getJob } from '../../server/jobs/jobs.ts';
import { readAnswer, receiveSmsReply } from '../../server/sms/replies.ts';
import { assignedJob } from '../fixtures/assigned-job.ts';

const clock = testClock();
const vendorPhone = '+447700900007';

function smsReply(id: string, from: string, text: string): SmsReply {
	return { type: 'message.received', data: { id, from, text } };
}

async function assignmentStatuses(jobId: number) {
	const rows = await sql<{ status: string }[]>`
		select status
		from assignments
		where job_id = ${jobId}
		order by id
	`;
	return rows.map((row) => row.status);
}

async function recordedReplies() {
	return await sql`select message_id, vendor_id, job_id, outcome from sms_replies order by message_id`;
}

test('yes and no are read whatever their case and surrounding whitespace', () => {
	expect(['YES', ' yes ', 'Yes\n', '\tyEs'].map(readAnswer)).toEqual([
		'confirm',
		'confirm',
		'confirm',
		'confirm',
	]);
	expect(['NO', ' no', 'No \n'].map(readAnswer)).toEqual(['decline', 'decline', 'decline']);
	expect(['yes please', 'Y', '', 'maybe'].map(readAnswer)).toEqual([null, null, null, null]);
});

test('a YES from the assigned vendor starts the job and records the message as evidence', async () => {
	const { jobId, vendorId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(smsReply('msg-1', vendorPhone, ' Yes '), clock);

	expect((await getJob(jobId)).state).toBe('in_progress');
	expect(await assignmentStatuses(jobId)).toEqual(['confirmed']);
	expect((await listEvents(jobId)).at(-1)).toMatchObject({
		kind: 'transition',
		fromState: 'assigned',
		toState: 'in_progress',
		actor: 'webhook:sms',
		evidence: { vendorId, messageId: 'msg-1', text: ' Yes ' },
	});
	expect(await recordedReplies()).toEqual([
		{ messageId: 'msg-1', vendorId, jobId, outcome: 'confirmed' },
	]);
});

test('a NO from the assigned vendor declines the offer and sends the job back to quoting', async () => {
	const { jobId, vendorId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(smsReply('msg-2', vendorPhone, 'no'), clock);

	expect((await getJob(jobId)).state).toBe('quoting');
	expect(await assignmentStatuses(jobId)).toEqual(['declined']);
	expect((await listEvents(jobId)).at(-1)).toMatchObject({
		fromState: 'assigned',
		toState: 'quoting',
		actor: 'webhook:sms',
		evidence: { vendorId, messageId: 'msg-2', text: 'no' },
	});
	expect(await recordedReplies()).toEqual([
		{ messageId: 'msg-2', vendorId, jobId, outcome: 'declined' },
	]);
});

test('a YES after the job has started finds no open offer and changes nothing', async () => {
	const { jobId, vendorId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(smsReply('msg-3', vendorPhone, 'YES'), clock);
	const eventsAfterFirst = await listEvents(jobId);

	await receiveSmsReply(smsReply('msg-4', vendorPhone, 'YES'), clock);

	expect(await listEvents(jobId)).toEqual(eventsAfterFirst);
	expect((await recordedReplies()).at(-1)).toEqual({
		messageId: 'msg-4',
		vendorId,
		jobId: null,
		outcome: 'no_open_offer',
	});
});

test('a YES after a NO finds no open offer and changes nothing', async () => {
	const { jobId, vendorId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(smsReply('msg-8', vendorPhone, 'NO'), clock);
	const eventsAfterNo = await listEvents(jobId);

	await receiveSmsReply(smsReply('msg-9', vendorPhone, 'YES'), clock);

	expect((await getJob(jobId)).state).toBe('quoting');
	expect(await assignmentStatuses(jobId)).toEqual(['declined']);
	expect(await listEvents(jobId)).toEqual(eventsAfterNo);
	expect((await recordedReplies()).at(-1)).toEqual({
		messageId: 'msg-9',
		vendorId,
		jobId: null,
		outcome: 'no_open_offer',
	});
});

test('a reply from an unknown number is recorded and changes nothing', async () => {
	const { jobId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(smsReply('msg-5', '+15550000000', 'YES'), clock);

	expect((await getJob(jobId)).state).toBe('assigned');
	expect(await recordedReplies()).toEqual([
		{ messageId: 'msg-5', vendorId: null, jobId: null, outcome: 'unknown_number' },
	]);
});

test('a reply that is neither yes nor no is recorded and changes nothing', async () => {
	const { jobId, vendorId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(smsReply('msg-6', vendorPhone, 'can I come Tuesday instead?'), clock);

	expect((await getJob(jobId)).state).toBe('assigned');
	expect(await recordedReplies()).toEqual([
		{ messageId: 'msg-6', vendorId, jobId: null, outcome: 'unreadable' },
	]);
});

test('the same message delivered twice starts the job once', async () => {
	const { jobId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(smsReply('msg-7', vendorPhone, 'yes'), clock);
	await receiveSmsReply(smsReply('msg-7', vendorPhone, 'yes'), clock);

	const starts = (await listEvents(jobId)).filter((event) => event.toState === 'in_progress');
	expect(starts).toHaveLength(1);
	expect(await recordedReplies()).toHaveLength(1);
});
