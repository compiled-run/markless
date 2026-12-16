import { expect, type Page, type Route } from '@playwright/test';
import { test } from 'vitest';
import { sql } from '../../server/db.ts';
import { usePageSession } from './support/browser.ts';
import { jobPath, quoting, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

async function failWhile(page: Page, pattern: string) {
	let failing = true;
	await page.route(pattern, async (route: Route) => {
		if (!failing) return await route.continue();
		await route.fulfill({
			status: 503,
			json: { message: 'connect ECONNREFUSED 127.0.0.1:5432' },
		});
	});
	return () => {
		failing = false;
	};
}

test('a list whose checks fail says so in plain words and recovers on its own', async () => {
	await seedJobs();
	await session.open('/');
	const page = session.page;
	const recover = await failWhile(page, '**/api/jobs?*');

	const problem = page.getByRole('alert');
	await expect(problem).toContainText('Could not load the jobs', { timeout: 8_000 });
	await expect(problem).not.toContainText('ECONNREFUSED');
	await expect(problem.getByRole('button', { name: 'Try again' })).toBeVisible();

	recover();
	await expect(page.getByRole('link', { name: quoting })).toBeVisible({ timeout: 8_000 });
});

test('a job page whose checks fail says so in plain words and recovers on its own', async () => {
	await seedJobs();
	const path = await jobPath(quoting);
	await session.open(path);
	const page = session.page;
	const recover = await failWhile(page, `**/api${path}`);

	const problem = page.getByRole('alert');
	await expect(problem).toContainText('Could not load this job', { timeout: 8_000 });
	await expect(problem).not.toContainText('ECONNREFUSED');

	recover();
	await expect(page.getByRole('heading', { name: quoting })).toBeVisible({ timeout: 8_000 });
});

// Open framework bug: an unrendered @else arm holding a component with its own @if is never built.
test.fails('a job page that failed while the server rendered it recovers on its own', async () => {
	await seedJobs();
	const path = await jobPath(quoting);
	await sql`alter table job_events rename to job_events_away`;
	try {
		await session.open(path);
		await expect(session.page.getByRole('alert')).toContainText('Could not load this job');
	} finally {
		await sql`alter table job_events_away rename to job_events`;
	}

	const heading = session.page.getByRole('heading', { name: quoting });
	await expect(heading).toBeVisible({ timeout: 8_000 });
});
