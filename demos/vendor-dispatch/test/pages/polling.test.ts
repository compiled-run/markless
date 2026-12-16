import { expect } from '@playwright/test';
import { test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { moveJob } from '../../server/jobs/jobs.ts';
import { usePageSession } from './support/browser.ts';
import { holdNextRequest } from './support/held-requests.ts';
import { jobId, jobPath, quoting, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('a check slower than the poll interval is not cancelled', async () => {
	await seedJobs();
	const path = await jobPath(quoting);
	await session.open(path);
	const page = session.page;
	const cancelled: string[] = [];
	page.on('requestfailed', (request) => cancelled.push(request.url()));
	await page.route(`**/api${path}`, async (route) => {
		await new Promise((done) => setTimeout(done, 4_000));
		await route.continue();
	});

	await moveJob(await jobId(quoting), 'cancelled', 'user:other', testClock());

	await expect(page.getByText('Cancelled', { exact: true })).toBeVisible({ timeout: 12_000 });
	expect(cancelled).toEqual([]);
});

test('the page says when what it shows is older than ten seconds', async () => {
	await seedJobs();
	const path = await jobPath(quoting);
	await session.open(path);
	const stuck = await holdNextRequest(session.page, `**/api${path}`);
	await stuck.arrived;

	const notice = session.page.getByText(/may be out of date/);
	await expect(notice).toBeVisible({ timeout: 15_000 });

	await stuck.pass();
	await expect(notice).toHaveCount(0, { timeout: 5_000 });
});

test('the timeline shows the newest 50 events and loads older ones on request', async () => {
	await seedJobs();
	const id = await jobId(quoting);
	for (let number = 1; number <= 60; number++) {
		await sql`
			insert into job_events (job_id, kind, actor, evidence, created_at)
			values (${id}, 'note', ${`user:note-${number}`}, '{}', ${testClock().now()})
		`;
	}
	await session.open(await jobPath(quoting));
	const timeline = session.page.getByRole('list', { name: 'Timeline, newest first' });
	const rows = timeline.locator(':scope > li');

	await expect(rows).toHaveCount(50);
	await expect(rows.first()).toContainText('user:note-60');

	await session.page.getByRole('button', { name: 'Show older events' }).click();
	await expect(rows).toHaveCount(61);
	await expect(rows.last()).toContainText('user:seed');
	await expect(session.page.getByRole('button', { name: 'Show older events' })).toHaveCount(0);
});
