import { expect, type Page } from '@playwright/test';
import { test } from 'vitest';
import { usePageSession } from './support/browser.ts';
import { holdNextRequest } from './support/held-requests.ts';
import { awaitingApproval, jobPath, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

function quoteRow(page: Page, vendorName: string) {
	return page.getByRole('listitem').filter({ hasText: vendorName }).first();
}

async function openAwaitingJob() {
	await seedJobs();
	await session.open(await jobPath(awaitingApproval));
	await expect(quoteRow(session.page, 'Bright Sparks Electrical')).toContainText('pending');
}

test('approve shows the new status at once, then the server assigns the job', async () => {
	await openAwaitingJob();
	const page = session.page;
	const row = quoteRow(page, 'Bright Sparks Electrical');
	const approving = await holdNextRequest(page, '**/api/quotes/*/approve');

	await row.getByRole('button', { name: 'Approve' }).click();
	await approving.arrived;
	await expect(row).toContainText('approved');

	await approving.pass();
	await expect(page.getByText('Assigned to Bright Sparks Electrical')).toBeVisible();
	await expect(quoteRow(page, 'Lapsed Electrics')).toContainText('rejected');
	await expect(row.getByRole('button', { name: 'Approve' })).toHaveCount(0);
});

test('an approve refused with 409 rolls back and shows the error until dismissed', async () => {
	await openAwaitingJob();
	const page = session.page;
	const row = quoteRow(page, 'Bright Sparks Electrical');
	const approving = await holdNextRequest(page, '**/api/quotes/*/approve');

	await row.getByRole('button', { name: 'Approve' }).click();
	await approving.arrived;
	await expect(row).toContainText('approved');

	await approving.answer(409, { error: 'Quote 3 is no longer pending' });
	await expect(row.getByRole('alert')).toContainText('Quote 3 is no longer pending');
	await expect(row).toContainText('pending');

	await row.getByRole('button', { name: 'Dismiss' }).click();
	await expect(row.getByRole('alert')).toHaveCount(0);
	await expect(row).toContainText('pending');
});

test('a reject pressed while an approve is out keeps its own guess until its own answer', async () => {
	await openAwaitingJob();
	const page = session.page;
	const row = quoteRow(page, 'Bright Sparks Electrical');
	const approving = await holdNextRequest(page, '**/api/quotes/*/approve');
	const rejecting = await holdNextRequest(page, '**/api/quotes/*/reject');

	await row.getByRole('button', { name: 'Approve' }).click();
	await approving.arrived;
	await row.getByRole('button', { name: 'Reject' }).click();
	await rejecting.arrived;
	await expect(row).toContainText('rejected');

	const approved = page.waitForResponse('**/api/quotes/*/approve');
	await approving.pass();
	await approved;
	await nextPoll(page);
	await expect(row.locator('[data-status]')).toHaveText('rejected');

	await rejecting.pass();
	await expect(row.getByRole('alert')).toContainText('not awaiting approval');
	await expect(row.locator('[data-status]')).toHaveText('approved');
	await expect(page.getByText('Assigned to Bright Sparks Electrical')).toBeVisible();
});

async function nextPoll(page: Page) {
	await page.waitForResponse((response) => /\/api\/jobs\/\d+$/.test(response.url()));
	await page.evaluate(
		() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
	);
}

test('a press that cannot reach the server rolls back and shows the error', async () => {
	await openAwaitingJob();
	const page = session.page;
	const row = quoteRow(page, 'Bright Sparks Electrical');
	await page.route('**/api/quotes/*/reject', (route) => route.abort('internetdisconnected'));

	await row.getByRole('button', { name: 'Reject' }).click();

	await expect(row.getByRole('alert')).toBeVisible();
	await expect(row.locator('[data-status]')).toHaveText('pending');
});
