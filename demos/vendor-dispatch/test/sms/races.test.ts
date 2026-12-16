import { afterAll, expect, test } from 'vitest';
import type { SmsReply } from '../../lib/sms.ts';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { getJob } from '../../server/jobs/jobs.ts';
import { receiveSmsReply } from '../../server/sms/replies.ts';
import { assignedJob } from '../fixtures/assigned-job.ts';
import { openOtherConnections } from '../fixtures/connections.ts';

const rounds = 20;
const lockHolder = openOtherConnections(1);

afterAll(() => lockHolder.end());

function yes(messageId: string, from: string): SmsReply {
	return { type: 'message.received', data: { id: messageId, from, text: 'YES' } };
}

async function untilSessionsWait(count: number) {
	for (;;) {
		const [{ waiting }] = await sql<{ waiting: number }[]>`
			select count(*) as waiting
			from pg_stat_activity
			where datname = current_database() and cardinality(pg_blocking_pids(pid)) > 0
		`;
		if (waiting >= count) return;
	}
}

test('the same YES delivered twice at the same instant starts the job exactly once', async () => {
	const clock = testClock();
	for (let round = 0; round < rounds; round++) {
		const phone = `+44770090${String(round).padStart(4, '0')}`;
		const { jobId } = await assignedJob(clock, phone);
		const message = yes(`race-${round}`, phone);

		let deliveries: Promise<unknown> | undefined;
		await lockHolder.begin(async (transaction) => {
			await transaction`select id from jobs where id = ${jobId} for update`;
			deliveries = Promise.all([
				receiveSmsReply(message, clock),
				receiveSmsReply(message, clock),
			]);
			await untilSessionsWait(2);
		});
		await deliveries;

		expect((await getJob(jobId)).state).toBe('in_progress');
		const starts = (await listEvents(jobId)).filter((event) => event.toState === 'in_progress');
		expect(starts).toHaveLength(1);
		expect(
			await sql`select outcome from sms_replies where message_id = ${message.data.id}`,
		).toEqual([{ outcome: 'confirmed' }]);
	}
});
