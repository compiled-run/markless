import { expect, test } from 'vitest';
import moveRoute from '../api/jobs/[id]/transition.post.ts';
import { runAgent } from '../server/agent/agent.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { getJob, moveJob } from '../server/jobs/jobs.ts';
import { addQuote } from '../server/quotes/quotes.ts';
import { createVendor } from '../server/vendors.ts';
import { assignedJob } from './fixtures/assigned-job.ts';
import { createJob } from './fixtures/create-job.ts';
import { apiContext } from './support/api.ts';

const clock = testClock();

async function move(jobId: number, to: string) {
	const body = JSON.stringify({ to, actor: 'user:ada' });
	const request = new Request('http://localhost/', { method: 'POST', body });
	const response = await moveRoute(apiContext(request, { id: String(jobId) }));
	return { status: response.status, body: await response.json() };
}

async function quotingJob() {
	const jobId = await createJob();
	await moveJob(jobId, 'quoting', 'user:ada', clock);
	return jobId;
}

async function awaitingApprovalJob() {
	const jobId = await quotingJob();
	const vendor = await createVendor({
		name: 'Flow',
		lat: 52.2,
		lng: 0.12,
		serviceRadiusKm: 10,
		active: true,
		trades: [{ trade: 'plumbing', licensedUntil: new Date('2099-01-01T00:00:00Z') }],
	});
	await addQuote(jobId, { vendorId: vendor.id, amountCents: 10_000 }, clock);
	await runAgent(jobId, clock);
	return jobId;
}

test('a person may open quoting, cancel, and complete work in progress', async () => {
	const jobId = await quotingJob();
	expect((await getJob(jobId)).state).toBe('quoting');
	expect((await move(jobId, 'cancelled')).body.state).toBe('cancelled');

	const { jobId: assigned } = await assignedJob(clock, '+447700900001');
	await sql`update assignments set status = 'confirmed' where job_id = ${assigned}`;
	await sql`update jobs set state = 'in_progress' where id = ${assigned}`;
	expect((await move(assigned, 'completed')).body.state).toBe('completed');
});

test('the route refuses each move that belongs to a flow and names the action to use', async () => {
	const quoting = await quotingJob();
	const toAwaiting = `Job ${quoting} cannot be moved to awaiting approval directly.`;
	expect(await move(quoting, 'awaiting_approval')).toEqual({
		status: 409,
		body: { message: `${toAwaiting} Run the agent, which proposes a quote.` },
	});

	const awaiting = await awaitingApprovalJob();
	expect((await move(awaiting, 'assigned')).body.message).toBe(
		`Job ${awaiting} cannot be moved to assigned directly. Approve a quote to assign the job.`,
	);
	expect((await move(awaiting, 'quoting')).body.message).toBe(
		`Job ${awaiting} cannot be moved to quoting directly. ` +
			'Reject the proposed quote to reopen quoting.',
	);

	const { jobId: assigned } = await assignedJob(clock, '+447700900002');
	for (const to of ['in_progress', 'quoting']) {
		expect(await move(assigned, to)).toMatchObject({ status: 409 });
	}
	expect((await move(assigned, 'in_progress')).body.message).toMatch(/SMS reply/);
	expect((await getJob(assigned)).state).toBe('assigned');
});

test('the database refuses an assigned job without a live assignment', async () => {
	const jobId = await quotingJob();
	for (const state of ['assigned', 'in_progress', 'completed']) {
		await expect(
			sql`update jobs set state = ${state} where id = ${jobId}`,
		).rejects.toMatchObject({
			code: '23514',
			constraint_name: 'jobs_need_live_assignment',
		});
	}
	expect((await getJob(jobId)).state).toBe('quoting');
});

test('the database refuses to decline the assignment of a job that stays assigned', async () => {
	const { jobId } = await assignedJob(clock, '+447700900003');
	const declining = sql`update assignments set status = 'declined' where job_id = ${jobId}`;
	await expect(declining).rejects.toMatchObject({ constraint_name: 'jobs_need_live_assignment' });

	await sql.begin(async (transaction) => {
		await transaction`update assignments set status = 'declined' where job_id = ${jobId}`;
		await transaction`update jobs set state = 'quoting' where id = ${jobId}`;
	});
	expect((await getJob(jobId)).state).toBe('quoting');
});
