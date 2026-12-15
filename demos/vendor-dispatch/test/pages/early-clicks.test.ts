import { expect } from '@playwright/test';
import { test } from 'vitest';
import { sql } from '../../server/db.ts';
import { usePageSession } from './support/browser.ts';
import { awaitingApproval, jobId, jobPath, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('an Approve pressed before the scripts arrive is sent once', async () => {
	await seedJobs();
	const page = session.page;
	await page.route('**/build/**/*.js', async (route) => {
		await new Promise((done) => setTimeout(done, 2_000));
		await route.continue();
	});
	const decisions: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('/api/quotes/')) decisions.push(request.url());
	});

	await page.goto(`${session.app.url}${await jobPath(awaitingApproval)}`, {
		waitUntil: 'domcontentloaded',
	});
	await page.getByRole('button', { name: 'Approve quote from Bright Sparks Electrical' }).click();

	await expect(page.getByText('Offered to Bright Sparks Electrical')).toBeVisible({
		timeout: 10_000,
	});
	expect(decisions).toHaveLength(1);
	const id = await jobId(awaitingApproval);
	const assignments = await sql`select id from assignments where job_id = ${id}`;
	expect(assignments).toHaveLength(1);
});
