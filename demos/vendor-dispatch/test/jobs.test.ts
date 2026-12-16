import { afterAll, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { ConflictError } from '../server/errors.ts';
import { createJob, getJob, moveJob, transition } from '../server/jobs/jobs.ts';
import { createSite } from '../server/sites.ts';
import { openOtherConnections } from './fixtures/connections.ts';

const otherPool = openOtherConnections(2);

afterAll(() => otherPool.end());

async function newJob(clock = testClock()) {
	const site = await createSite({ name: 'Mill yard', lat: 51.5, lng: -0.1 });
	return await createJob({ siteId: site.id, trade: 'plumbing', title: 'Burst pipe' }, clock);
}

test('a new job starts in the new state with both times from the clock', async () => {
	const clock = testClock(new Date('2026-04-01T08:00:00Z'));
	const job = await newJob(clock);
	expect(job).toMatchObject({ state: 'new', trade: 'plumbing', title: 'Burst pipe' });
	expect(job.createdAt).toEqual(new Date('2026-04-01T08:00:00Z'));
	expect(job.updatedAt).toEqual(job.createdAt);
});

test('a legal move changes the state and stamps updated_at from the clock', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	clock.advance(1);
	const quoting = await sql.begin((transaction) =>
		transition(transaction, job, 'quoting', 'user:ada', clock),
	);
	expect(quoting.state).toBe('quoting');
	expect(quoting.updatedAt).toEqual(clock.now());
	expect((await getJob(job.id)).state).toBe('quoting');
});

test('two moves from the same state at once: one wins, the other gets a conflict', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	const results = await Promise.allSettled([
		sql.begin((transaction) => transition(transaction, job, 'quoting', 'user:ada', clock)),
		otherPool.begin((transaction) =>
			transition(transaction, job, 'cancelled', 'user:bo', clock),
		),
	]);
	const won = results.filter((result) => result.status === 'fulfilled');
	const lost = results.filter((result) => result.status === 'rejected');
	expect(won).toHaveLength(1);
	expect(lost).toHaveLength(1);
	expect(lost[0].reason).toBeInstanceOf(ConflictError);
	expect((await getJob(job.id)).state).toBe(won[0].value.state);
});

test('a move from a stale copy of the job is a conflict and changes nothing', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	const stale = sql.begin((transaction) =>
		transition(transaction, job, 'cancelled', 'user:bo', clock),
	);
	await expect(stale).rejects.toThrow(ConflictError);
	expect((await getJob(job.id)).state).toBe('quoting');
});

test('moveJob refuses a move the transitions table does not list', async () => {
	const clock = testClock();
	const job = await newJob(clock);
	await expect(moveJob(job.id, 'completed', 'user:ada', clock)).rejects.toThrow(
		`Job ${job.id} is new and cannot become completed`,
	);
	expect((await getJob(job.id)).state).toBe('new');
});

test('the database refuses a state outside its CHECK, even from raw SQL', async () => {
	const job = await newJob();
	await expect(sql`update jobs set state = 'paused' where id = ${job.id}`).rejects.toMatchObject({
		code: '23514',
		constraint_name: 'jobs_state_check',
	});
});

test('the database refuses a priority outside its CHECK, even from raw SQL', async () => {
	const job = await newJob();
	await expect(
		sql`update jobs set priority = 'someday' where id = ${job.id}`,
	).rejects.toMatchObject({
		code: '23514',
		constraint_name: 'jobs_priority_check',
	});
});
