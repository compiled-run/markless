import { expect, test } from 'vitest';
import { runAgent } from '../server/agent/agent.ts';
import { approveQuote } from '../server/quotes/approvals.ts';
import { getAssignment } from '../server/quotes/assignments.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { getJob } from '../server/jobs/jobs.ts';
import { addQuote } from '../server/quotes/quotes.ts';
import { receiveSmsReply } from '../server/sms/replies.ts';
import { createVendor } from '../server/vendors.ts';
import { assignedJob } from './fixtures/assigned-job.ts';

const vendorPhone = '+447700900007';

function no(messageId: string) {
	return {
		type: 'message.received',
		data: { id: messageId, from: vendorPhone, text: 'NO' },
	} as const;
}

async function otherHeatingVendor() {
	return await createVendor({
		name: 'Toasty',
		lat: 53.81,
		lng: -1.55,
		serviceRadiusKm: 15,
		active: true,
		trades: [{ trade: 'heating', licensedUntil: new Date('2027-01-01T00:00:00Z') }],
	});
}

test('after a decline, another vendor quote can be approved and offered', async () => {
	const clock = testClock();
	const { jobId } = await assignedJob(clock, vendorPhone);
	await receiveSmsReply(no('msg-1'), clock);

	const other = await otherHeatingVendor();
	const quote = await addQuote(jobId, { vendorId: other.id, amountCents: 32_000 }, clock);
	expect((await runAgent(jobId, clock)).quoteId).toBe(quote.id);
	const assignment = await approveQuote(quote.id, 'user:bo', clock);

	expect(assignment).toMatchObject({ vendorId: other.id, status: 'offered' });
	expect(await getAssignment(jobId)).toEqual(assignment);
	expect((await getJob(jobId)).state).toBe('assigned');
});

test('the database allows a new offer beside a declined one, never two live offers', async () => {
	const clock = testClock();
	const { jobId, vendorId } = await assignedJob(clock, vendorPhone);
	const [{ quoteId }] = await sql<{ quoteId: number }[]>`
		select quote_id
		from assignments
		where job_id = ${jobId}
	`;
	const secondOffer = () => sql`
		insert into assignments (job_id, vendor_id, quote_id, created_at)
		values (${jobId}, ${vendorId}, ${quoteId}, ${clock.now()})
	`;

	await expect(secondOffer()).rejects.toMatchObject({
		code: '23505',
		constraint_name: 'assignments_one_live_per_job',
	});

	await receiveSmsReply(no('msg-2'), clock);
	await expect(secondOffer()).resolves.toBeDefined();
});

test('the database refuses an assignment status outside its CHECK', async () => {
	const { jobId } = await assignedJob(testClock(), vendorPhone);
	const change = sql`update assignments set status = 'maybe' where job_id = ${jobId}`;
	await expect(change).rejects.toMatchObject({
		code: '23514',
		constraint_name: 'assignments_status_check',
	});
});
