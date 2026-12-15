import { beforeEach, expect, test } from 'vitest';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { listTasks } from '../server/queue.ts';
import { seed } from '../server/seed.ts';

beforeEach(async () => {
	await sql`insert into trade_codes (code, trade) values ('PLMB', 'plumbing')`;
});

test('the seed creates a job in every state', async () => {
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
});

test('the seed fills sites, vendors with phones, quotes, assignments and ledger entries', async () => {
	await seed(testClock());
	const [counts] = await sql`
		select
			(select count(*) from sites) as sites,
			(select count(*) from vendors) as vendors,
			(select count(*) from vendor_phones) as vendor_phones,
			(select count(*) from quotes) as quotes,
			(select count(*) from assignments) as assignments,
			(select count(*) from ledger_entries) as ledger_entries
	`;
	expect(counts).toEqual({
		sites: 4,
		vendors: 5,
		vendorPhones: 5,
		quotes: 9,
		assignments: 3,
		ledgerEntries: 3,
	});
});

test('the seed leaves one follow-up due now and one in the future', async () => {
	const clock = testClock();
	await seed(clock);
	const runTimes = (await listTasks('pending')).map(
		(task) => task.runAt.getTime() <= clock.now().getTime(),
	);
	expect(runTimes).toEqual([true, false]);
});

test('the seed receives one work order that maps and one that fails mapping', async () => {
	await seed(testClock());
	const orders =
		await sql`select external_id, job_id is not null as mapped from work_orders_raw order by id`;
	expect(orders).toEqual([
		{ externalId: 'WO-1001', mapped: true },
		{ externalId: 'WO-1002', mapped: false },
	]);
});

test('the agent passed over the lapsed licence for the loading bay lights', async () => {
	await seed(testClock());
	const [decision] = await sql`
		select job_events.evidence from job_events join jobs on jobs.id = job_events.job_id
		where jobs.title = 'Loading bay lights flicker' and job_events.kind = 'agent_decision'
	`;
	expect(decision.evidence.reason).toBe(
		'Bright Sparks Electrical is the cheapest qualified electrical vendor in range',
	);
});
