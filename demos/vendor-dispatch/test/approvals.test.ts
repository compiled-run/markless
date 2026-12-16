import { afterAll, expect, test } from 'vitest';
import { runAgent } from '../server/agent/agent.ts';
import { approveQuote, rejectQuote } from '../server/quotes/approvals.ts';
import { getAssignment } from '../server/quotes/assignments.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { ConflictError } from '../server/errors.ts';
import { listEvents } from '../server/jobs/events.ts';
import { createJob, getJob, moveJob } from '../server/jobs/jobs.ts';
import { addQuote, listQuotes } from '../server/quotes/quotes.ts';
import { createSite } from '../server/sites.ts';
import { createVendor } from '../server/vendors.ts';
import { openOtherConnections } from './fixtures/connections.ts';

const otherPool = openOtherConnections(2);

afterAll(() => otherPool.end());

async function jobAwaitingApproval(clock = testClock()) {
	const site = await createSite({ name: 'Library', lat: 53.8, lng: -1.55 });
	const job = await createJob(
		{ siteId: site.id, trade: 'heating', title: 'Radiators cold' },
		clock,
	);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	const vendor = (name: string) =>
		createVendor({
			name,
			lat: 53.81,
			lng: -1.55,
			serviceRadiusKm: 15,
			active: true,
			trades: [{ trade: 'heating', licensedUntil: new Date('2027-01-01T00:00:00Z') }],
		});
	const cheap = await addQuote(
		job.id,
		{ vendorId: (await vendor('Warm')).id, amountCents: 30_000 },
		clock,
	);
	const dear = await addQuote(
		job.id,
		{ vendorId: (await vendor('Toasty')).id, amountCents: 45_000 },
		clock,
	);
	await runAgent(job.id, clock);
	return { clock, job, cheap, dear };
}

async function waitUntilAQueryWaitsOnALock() {
	for (;;) {
		const [{ waiting }] = await sql<{ waiting: number }[]>`
			select count(*) as waiting from pg_stat_activity
			where datname = current_database() and wait_event_type = 'Lock'
		`;
		if (waiting > 0) return;
	}
}

test('approving a quote assigns its vendor, rejects the other quotes and moves the job to assigned', async () => {
	const { clock, job, cheap, dear } = await jobAwaitingApproval();
	const assignment = await approveQuote(cheap.id, 'user:bo', clock);

	expect(assignment).toMatchObject({
		jobId: job.id,
		vendorId: cheap.vendorId,
		quoteId: cheap.id,
		status: 'offered',
	});
	expect(await getAssignment(job.id)).toEqual(assignment);
	expect((await listQuotes(job.id)).map((quote) => [quote.id, quote.status])).toEqual([
		[cheap.id, 'approved'],
		[dear.id, 'rejected'],
	]);
	expect((await getJob(job.id)).state).toBe('assigned');
	expect((await listEvents(job.id)).at(-1)).toMatchObject({
		kind: 'transition',
		fromState: 'awaiting_approval',
		toState: 'assigned',
		actor: 'user:bo',
		evidence: { quoteId: cheap.id, vendorId: cheap.vendorId },
	});
});

test('rejecting a quote marks it rejected and moves the job back to quoting', async () => {
	const { clock, job, cheap, dear } = await jobAwaitingApproval();
	const rejected = await rejectQuote(cheap.id, 'user:bo', clock);

	expect(rejected.status).toBe('rejected');
	expect((await listQuotes(job.id)).map((quote) => [quote.id, quote.status])).toEqual([
		[cheap.id, 'rejected'],
		[dear.id, 'pending'],
	]);
	expect((await getJob(job.id)).state).toBe('quoting');
	expect(await getAssignment(job.id)).toBeNull();
	expect((await listEvents(job.id)).at(-1)).toMatchObject({
		kind: 'transition',
		fromState: 'awaiting_approval',
		toState: 'quoting',
		actor: 'user:bo',
		evidence: { quoteId: cheap.id },
	});
});

test('the agent records its proposed quote, and leaving awaiting approval clears it', async () => {
	const { clock, job, cheap } = await jobAwaitingApproval();
	expect((await getJob(job.id)).proposedQuoteId).toBe(cheap.id);

	await rejectQuote(cheap.id, 'user:bo', clock);
	expect((await getJob(job.id)).proposedQuoteId).toBeNull();
});

test('rejecting a quote the agent did not propose marks only that quote', async () => {
	const { clock, job, cheap, dear } = await jobAwaitingApproval();
	const eventsBefore = await listEvents(job.id);

	const rejected = await rejectQuote(dear.id, 'user:bo', clock);

	expect(rejected.status).toBe('rejected');
	expect(await getJob(job.id)).toMatchObject({
		state: 'awaiting_approval',
		proposedQuoteId: cheap.id,
	});
	expect((await listQuotes(job.id)).map((quote) => quote.status)).toEqual([
		'pending',
		'rejected',
	]);
	expect(await listEvents(job.id)).toEqual(eventsBefore);
	expect((await approveQuote(cheap.id, 'user:bo', clock)).quoteId).toBe(cheap.id);
});

test('approving a quote that is no longer pending is a conflict and leaves no assignment behind', async () => {
	const { clock, job, cheap } = await jobAwaitingApproval();
	await sql`update quotes set status = 'rejected' where id = ${cheap.id}`;
	await expect(approveQuote(cheap.id, 'user:bo', clock)).rejects.toThrow(
		`Quote ${cheap.id} is no longer pending`,
	);
	expect(await getAssignment(job.id)).toBeNull();
	expect((await getJob(job.id)).state).toBe('awaiting_approval');
});

test('two approvals at once: exactly one wins and the other gets a conflict', async () => {
	const { clock, job, cheap, dear } = await jobAwaitingApproval();
	const results = await Promise.allSettled([
		approveQuote(cheap.id, 'user:bo', clock),
		approveQuote(dear.id, 'user:cy', clock),
	]);
	expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
	const lost = results.filter((result) => result.status === 'rejected');
	expect(lost).toHaveLength(1);
	expect(lost[0].reason).toBeInstanceOf(ConflictError);
	expect(await sql`select id from assignments where job_id = ${job.id}`).toHaveLength(1);
	expect((await getJob(job.id)).state).toBe('assigned');
});

test('the unique job_id refuses a second assignment even when both approvals passed every check', async () => {
	const { clock, job, cheap, dear } = await jobAwaitingApproval();
	let approving: Promise<unknown> | undefined;
	await otherPool.begin(async (transaction) => {
		await transaction`
			insert into assignments (job_id, vendor_id, quote_id, created_at)
			values (${job.id}, ${dear.vendorId}, ${dear.id}, ${clock.now()})
		`;
		approving = approveQuote(cheap.id, 'user:bo', clock);
		approving.catch(() => {});
		await waitUntilAQueryWaitsOnALock();
	});
	await expect(approving).rejects.toThrow(`Job ${job.id} is already assigned`);
	expect((await listQuotes(job.id)).map((quote) => quote.status)).toEqual(['pending', 'pending']);
	expect((await getJob(job.id)).state).toBe('awaiting_approval');
});

test('a job that is not awaiting approval refuses both approve and reject', async () => {
	const { clock, job, cheap } = await jobAwaitingApproval();
	await moveJob(job.id, 'cancelled', 'user:ada', clock);
	await expect(approveQuote(cheap.id, 'user:bo', clock)).rejects.toThrow(ConflictError);
	await expect(rejectQuote(cheap.id, 'user:bo', clock)).rejects.toThrow(ConflictError);
});
