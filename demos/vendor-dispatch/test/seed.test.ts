import { expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { seed } from '../server/seed.ts';

test('the seed fills sites, vendors, quotes and a job in every state', async () => {
	await seed(testClock());
	const states = await sql<{ state: string }[]>`select distinct state from jobs order by state`;
	expect(states.map((row) => row.state)).toEqual([
		'assigned',
		'awaiting_approval',
		'cancelled',
		'completed',
		'in_progress',
		'new',
		'quoting',
	]);
	const [counts] = await sql`
		select (select count(*) from sites) as sites, (select count(*) from vendors) as vendors,
		       (select count(*) from quotes) as quotes, (select count(*) from assignments) as assignments
	`;
	expect(counts).toEqual({ sites: 3, vendors: 5, quotes: 9, assignments: 3 });
});

test('the agent passed over the lapsed licence for the loading bay lights', async () => {
	await seed(testClock());
	const [decision] = await sql`
		select job_events.evidence from job_events join jobs on jobs.id = job_events.job_id
		where jobs.title = 'Loading bay lights flicker' and job_events.kind = 'agent_decision'
	`;
	expect(decision.evidence.reason).toBe('Bright Sparks Electrical is the cheapest qualified electrical vendor in range');
});
