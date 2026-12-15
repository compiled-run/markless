import { afterAll, expect, test } from 'vitest';
import { runAgent } from '../server/agent.ts';
import { approveQuote } from '../server/approvals.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { getJobDetail } from '../server/job-detail.ts';
import { moveJob } from '../server/jobs.ts';
import { addQuote } from '../server/quotes.ts';
import { createVendor } from '../server/vendors.ts';
import { openOtherConnections } from './fixtures/connections.ts';
import { createJob } from './fixtures/create-job.ts';

const clock = testClock();
const lockHolder = openOtherConnections(1);

afterAll(() => lockHolder.end());

async function awaitingApproval() {
	const jobId = await createJob();
	await moveJob(jobId, 'quoting', 'user:ada', clock);
	const vendor = await createVendor({
		name: 'Flow',
		lat: 52.2,
		lng: 0.12,
		serviceRadiusKm: 10,
		active: true,
		trades: [{ trade: 'plumbing', licensedUntil: new Date('2099-01-01T00:00:00Z') }],
	});
	const quote = await addQuote(jobId, { vendorId: vendor.id, amountCents: 10_000 }, clock);
	await runAgent(jobId, clock);
	return { jobId, quoteId: quote.id };
}

async function waitUntilAReadWaitsOnALock() {
	for (;;) {
		const [{ waiting }] = await sql<{ waiting: number }[]>`
			select count(*)::int as waiting
			from pg_stat_activity
			where datname = current_database() and wait_event_type = 'Lock'
		`;
		if (waiting > 0) return;
	}
}

test('an approval committed while the detail is being read never shows up in half of it', async () => {
	for (let round = 0; round < 50; round += 1) {
		const { jobId, quoteId } = await awaitingApproval();

		let reading: ReturnType<typeof getJobDetail> | undefined;
		await lockHolder.begin(async (transaction) => {
			await transaction`lock table sites in access exclusive mode`;
			reading = getJobDetail(jobId);
			await waitUntilAReadWaitsOnALock();
			await approveQuote(quoteId, 'user:bo', clock);
		});
		const detail = await reading;

		expect(detail?.job.state).toBe('awaiting_approval');
		expect(detail?.quotes.map((quote) => quote.status)).toEqual(['pending']);
		expect(detail?.assignment).toBeNull();
		expect(detail?.events.at(-1)?.toState).toBe('awaiting_approval');
	}
});
