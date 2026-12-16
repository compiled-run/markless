import { expect } from '@playwright/test';
import { test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { createJob } from '../../server/jobs/jobs.ts';
import { seed } from '../../server/seed/seed.ts';
import { createSite } from '../../server/sites.ts';
import { usePageSession } from './support/browser.ts';

const session = usePageSession();
const clock = testClock();

test('the list shows every job, and each row opens its job', async () => {
	await seed(clock);
	await session.open('/');
	const page = session.page;

	await expect(page.getByRole('link', { name: 'Leak under the sinks' })).toBeVisible();
	const warehouseJobs = page.getByRole('listitem').filter({ hasText: 'Riverside warehouse' });
	await expect(warehouseJobs).toHaveCount(4);

	await page.getByRole('link', { name: 'Leak under the sinks' }).click();
	await expect(page).toHaveURL(/\/jobs\/\d+$/);
});

test('a state filter changes the list and the address, and survives a reload', async () => {
	await seed(clock);
	await session.open('/');
	const page = session.page;

	await page.getByRole('button', { name: 'State' }).click();
	await page.getByRole('option', { name: 'Quoting' }).click();
	await page.getByRole('button', { name: 'Show jobs' }).click();

	await expect(page).toHaveURL(/[?&]state=quoting/);
	await expect(page.getByRole('link', { name: 'Dripping tap in the kitchen' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Leak under the sinks' })).toHaveCount(0);

	await page.reload();
	await expect(page.getByRole('button', { name: 'State' })).toHaveText('Quoting');
	await expect(page.getByRole('link', { name: 'Leak under the sinks' })).toHaveCount(0);
});

test('an empty list says whether no jobs exist or the filters match none', async () => {
	await session.open('/');
	await expect(session.page.getByText('No jobs yet.')).toBeVisible();

	await seed(clock);
	await session.open('/?state=quoting&trade=roofing');
	await expect(session.page.getByText('No jobs match these filters.')).toBeVisible();
});

test('a slow first load shows placeholder rows until the jobs arrive', async () => {
	await seed(clock);
	let release = () => {};
	const released = new Promise<void>((done) => (release = done));
	let locked = () => {};
	const lockHeld = new Promise<void>((done) => (locked = done));
	const holding = sql.begin(async (transaction) => {
		await transaction`lock table jobs in access exclusive mode`;
		locked();
		await released;
	});
	await lockHeld;

	await session.page.goto(`${session.app.url}/`, { waitUntil: 'commit' });
	await expect(session.page.getByRole('list', { name: 'Loading jobs' })).toBeVisible();

	release();
	await holding;
	await expect(session.page.getByRole('link', { name: 'Leak under the sinks' })).toBeVisible();
});

test('a failed load shows the error, and Try again loads the jobs', async () => {
	await seed(clock);
	await session.page.addInitScript(() => {
		Object.defineProperty(document, 'hidden', { get: () => true });
	});
	await sql`alter table jobs rename to jobs_away`;
	try {
		await session.open('/');
		await expect(session.page.getByRole('alert')).toContainText('Could not load the jobs');
	} finally {
		await sql`alter table jobs_away rename to jobs`;
	}

	await session.page.getByRole('button', { name: 'Try again' }).click();
	await expect(session.page.getByRole('link', { name: 'Leak under the sinks' })).toBeVisible();
	await expect(session.page.getByRole('alert')).toHaveCount(0);
});

test('a job another client adds appears within one poll', async () => {
	const site = await createSite({ name: 'Harbour depot', lat: 51.5, lng: -0.1 });
	await session.open('/');
	await expect(session.page.getByText('No jobs yet.')).toBeVisible();

	await createJob({ siteId: site.id, trade: 'glazing', title: 'Cracked window' }, clock);

	const added = session.page.getByRole('link', { name: 'Cracked window' });
	await expect(added).toBeVisible({ timeout: 4_500 });
	await expect(session.page.getByRole('list', { name: 'Loading jobs' })).toHaveCount(0);
});
