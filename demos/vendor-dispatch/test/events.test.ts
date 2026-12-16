import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { listEvents } from '../server/jobs/events.ts';
import { createJob, getJob, moveJob, transition } from '../server/jobs/jobs.ts';
import { createSite } from '../server/sites.ts';

async function newJob(clock = testClock()) {
	const site = await createSite({ name: 'Canal wharf', lat: 53.4, lng: -2.2 });
	return await createJob(
		{ siteId: site.id, trade: 'electrical', title: 'No power on floor two' },
		clock,
	);
}

test('every transition leaves an event with its states, actor and time', async () => {
	const clock = testClock(new Date('2026-05-01T10:00:00Z'));
	const job = await newJob(clock);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	clock.advance(1);
	await moveJob(job.id, 'cancelled', 'user:bo', clock);

	const events = await listEvents(job.id);
	expect(
		events.map(({ kind, fromState, toState, actor }) => ({ kind, fromState, toState, actor })),
	).toEqual([
		{ kind: 'transition', fromState: 'new', toState: 'quoting', actor: 'user:ada' },
		{ kind: 'transition', fromState: 'quoting', toState: 'cancelled', actor: 'user:bo' },
	]);
	expect(events.map((event) => event.createdAt)).toEqual([
		new Date('2026-05-01T10:00:00Z'),
		new Date('2026-05-02T10:00:00Z'),
	]);
});

test('evidence passed to a transition is stored with its event', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	await sql.begin((transaction) =>
		transition(transaction, job, 'quoting', 'user:ada', clock, { reason: 'Two quotes needed' }),
	);
	const [event] = await listEvents(job.id);
	expect(event.evidence).toEqual({ reason: 'Two quotes needed' });
});

test('the database refuses to update an event', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	await expect(
		sql`update job_events set actor = 'user:mallory' where job_id = ${job.id}`,
	).rejects.toThrow('job_events is append-only: UPDATE refused');
	expect((await listEvents(job.id))[0].actor).toBe('user:ada');
});

test('the database refuses to delete an event', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	await expect(sql`delete from job_events where job_id = ${job.id}`).rejects.toThrow(
		'job_events is append-only: DELETE refused',
	);
	expect(await listEvents(job.id)).toHaveLength(1);
});

test('a failure after the state change rolls back both the state and its event', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	const failing = sql.begin(async (transaction) => {
		await transition(transaction, job, 'quoting', 'user:ada', clock);
		throw new Error('the next step failed');
	});
	await expect(failing).rejects.toThrow('the next step failed');
	expect((await getJob(job.id)).state).toBe('new');
	expect(await listEvents(job.id)).toEqual([]);
});
