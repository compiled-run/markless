import { expect, type Page } from '@playwright/test';
import { test } from 'vitest';
import { usePageSession } from './support/browser.ts';
import { holdNextRequest } from './support/held-requests.ts';
import { awaitingApproval, jobPath, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();
const chosen = 'Bright Sparks Electrical';
const other = 'Lapsed Electrics';

function quoteRow(page: Page, vendorName: string) {
	const quotes = page.getByRole('region', { name: 'Quotes' });
	return quotes.getByRole('listitem').filter({ hasText: vendorName }).first();
}

function statusOf(page: Page, vendorName: string) {
	return quoteRow(page, vendorName).locator('[data-status]');
}

async function openAwaitingJob() {
	await seedJobs();
	await session.open(await jobPath(awaitingApproval));
	await expect(statusOf(session.page, chosen)).toHaveText('Pending');
}

test('each decision button names the vendor it decides', async () => {
	await openAwaitingJob();
	const page = session.page;

	await expect(page.getByRole('button', { name: `Approve quote from ${chosen}` })).toBeVisible();
	await expect(page.getByRole('button', { name: `Reject quote from ${other}` })).toBeVisible();
});

test('approve shows at once, then the job is offered, and focus moves to the quotes', async () => {
	await openAwaitingJob();
	const page = session.page;
	const approving = await holdNextRequest(page, '**/api/quotes/*/approve');

	await page.getByRole('button', { name: `Approve quote from ${chosen}` }).click();
	await approving.arrived;
	await expect(statusOf(page, chosen)).toHaveText('Approved');

	await approving.pass();
	await expect(page.getByText(`Offered to ${chosen}, waiting for their reply`)).toBeVisible();
	await expect(statusOf(page, other)).toHaveText('Rejected');
	await expect(page.getByRole('status').filter({ hasText: 'Approved the quote' })).toHaveText(
		`Approved the quote from ${chosen}.`,
	);
	await expect(page.getByRole('heading', { name: 'Quotes' })).toBeFocused();
});

test('a second press while a decision sends sends nothing and keeps the first guess', async () => {
	await openAwaitingJob();
	const page = session.page;
	const approving = await holdNextRequest(page, '**/api/quotes/*/approve');
	const decisions: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('/api/quotes/')) decisions.push(request.url());
	});

	await page.getByRole('button', { name: `Approve quote from ${chosen}` }).click();
	await approving.arrived;
	await page.getByRole('button', { name: `Reject quote from ${chosen}` }).click({ force: true });
	await page.getByRole('button', { name: `Approve quote from ${other}` }).click({ force: true });

	await expect(statusOf(page, chosen)).toHaveText('Approved');
	await expect(statusOf(page, other)).toHaveText('Pending');
	expect(decisions).toHaveLength(1);
	await approving.pass();
	await expect(page.getByText(`Offered to ${chosen}, waiting for their reply`)).toBeVisible();
});

test('a refused approve is undone and says which quote and why', async () => {
	await openAwaitingJob();
	const page = session.page;
	const approving = await holdNextRequest(page, '**/api/quotes/*/approve');

	await page.getByRole('button', { name: `Approve quote from ${chosen}` }).click();
	await approving.arrived;
	await approving.answer(409, { message: 'Quote 3 is no longer pending' });

	const reason = 'Quote 3 is no longer pending';
	const said = `Could not approve the quote from ${chosen}, so it is pending again: ${reason}.`;
	await expect(page.getByRole('status').filter({ hasText: 'Could not' })).toHaveText(said);
	await expect(quoteRow(page, chosen)).toContainText('Quote 3 is no longer pending');
	await expect(page.getByRole('alert')).toHaveCount(0);

	await quoteRow(page, chosen).getByRole('button', { name: 'Dismiss' }).click();
	await expect(statusOf(page, chosen)).toHaveText('Pending');
	await expect(page.getByRole('heading', { name: 'Quotes' })).toBeFocused();
});

test('a press that cannot reach the server is undone and says so in plain words', async () => {
	await openAwaitingJob();
	const page = session.page;
	await page.route('**/api/quotes/*/reject', (route) => route.abort('internetdisconnected'));

	await page.getByRole('button', { name: `Reject quote from ${chosen}` }).click();

	await expect(quoteRow(page, chosen)).toContainText('Could not reach the server');
	await expect(page.getByRole('heading', { name: 'Quotes' })).toBeFocused();
});

test('Approve works as a plain form without JavaScript', async () => {
	await seedJobs();
	const path = await jobPath(awaitingApproval);
	const page = await session.openWithoutScripts(path);

	await page.getByRole('button', { name: `Approve quote from ${chosen}` }).click();

	await expect(page).toHaveURL(new RegExp(`${path}$`));
	await expect(page.getByText(`Offered to ${chosen}, waiting for their reply`)).toBeVisible();
	await expect(statusOf(page, chosen)).toHaveText('Approved');
});
