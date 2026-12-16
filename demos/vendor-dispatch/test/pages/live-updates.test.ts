import { expect } from '@playwright/test';
import { test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { moveJob } from '../../server/jobs/jobs.ts';
import { usePageSession } from './support/browser.ts';
import { jobId, jobPath, quoting, seedJobs } from './support/seeded-jobs.ts';
import { countSightingsAfterLoad } from './support/text-watch.ts';

const session = usePageSession();

test('a change another client makes to a job appears on its page within one poll', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	await expect(session.page.getByText('Quoting', { exact: true })).toBeVisible();

	await moveJob(await jobId(quoting), 'cancelled', 'user:other', testClock());

	const cancelled = session.page.getByText('Cancelled', { exact: true });
	await expect(cancelled).toBeVisible({ timeout: 4_500 });
});

test('leaving the job page stops its poll, and the list polls instead', async () => {
	await seedJobs();
	const path = await jobPath(quoting);
	await session.open(path);
	await session.page.waitForResponse((response) => response.url().endsWith(`/api${path}`));

	await session.page.getByRole('link', { name: 'All jobs' }).click();
	await expect(session.page.getByRole('heading', { name: 'Jobs' })).toBeVisible();
	const jobPollsBefore = session.apiRequests(`/api${path}`).length;

	await session.page.waitForResponse(
		(response) => new URL(response.url()).pathname === '/api/jobs',
	);
	await session.page.waitForResponse(
		(response) => new URL(response.url()).pathname === '/api/jobs',
	);

	expect(session.apiRequests(`/api${path}`)).toHaveLength(jobPollsBefore);
});

test('a poll never brings the loading state back', async () => {
	await seedJobs();
	const loadingSightings = await countSightingsAfterLoad(session.page, 'Loading the job');
	await session.open(await jobPath(quoting));
	await expect(session.page.getByRole('heading', { name: quoting })).toBeVisible();

	await sql`update jobs set title = 'Dripping tap, now urgent' where title = ${quoting}`;

	const renamed = session.page.getByRole('heading', { name: 'Dripping tap, now urgent' });
	await expect(renamed).toBeVisible({ timeout: 4_500 });
	expect(await loadingSightings()).toBe(0);
});
