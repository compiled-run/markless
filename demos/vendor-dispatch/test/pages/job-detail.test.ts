import { expect } from '@playwright/test';
import { test } from 'vitest';
import { usePageSession } from './support/browser.ts';
import { awaitingApproval, jobPath, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('a job shows its site, trade, state and quotes with vendor, price and distance', async () => {
	await seedJobs();
	await session.open(await jobPath(awaitingApproval));
	const page = session.page;

	await expect(page.getByRole('heading', { name: awaitingApproval })).toBeVisible();
	await expect(page.getByText('Riverside warehouse')).toBeVisible();
	await expect(page.getByText('Awaiting approval', { exact: true })).toBeVisible();

	const quotes = page.getByRole('region', { name: 'Quotes' });
	const brightSparks = quotes.getByRole('listitem').filter({ hasText: 'Bright Sparks Electrical' });
	await expect(brightSparks.first()).toContainText('£240.00');
	await expect(brightSparks.first()).toContainText('4.6 km');
	await expect(brightSparks.first()).toContainText('Pending');
});

test('the timeline is newest first, and a decision says why each candidate lost', async () => {
	await seedJobs();
	await session.open(await jobPath(awaitingApproval));
	const timeline = session.page.getByRole('list', { name: 'Timeline' });
	const events = timeline.locator(':scope > li');

	await expect(events).toHaveCount(3);
	await expect(events.nth(0)).toContainText('Quoting to Awaiting approval, for quote');
	await expect(events.nth(0)).toContainText('agent');
	await expect(events.nth(1)).toContainText('Agent decision');
	await expect(events.nth(1)).toContainText(
		'Lapsed Electrics, £180.00, 4.9 km: electrical licence has expired',
	);
	await expect(events.nth(1)).toContainText('Bright Sparks Electrical, £240.00, 4.6 km: chosen');
	await expect(events.nth(2)).toContainText('New to Quoting');
	await expect(events.nth(2)).toContainText('user:seed');
});

// Open framework bug: an @else arm's prop expressions run while the @if takes its first arm.
test.fails('a job that does not exist shows a plain not-found page', async () => {
	await session.open('/jobs/999999');
	await expect(session.page.getByRole('heading', { name: 'Job not found' })).toBeVisible();
});

// Open framework bug: a page cannot set its HTTP status from a value it loads asynchronously.
test.fails('a job that does not exist answers with status 404', async () => {
	const response = await fetch(`${session.app.url}/jobs/999999`);
	expect(response.status).toBe(404);
});
