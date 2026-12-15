import { expect } from '@playwright/test';
import { test } from 'vitest';
import { usePageSession } from './support/browser.ts';
import { awaitingApproval, jobPath, quoting, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('Run the agent on a quoting job records its decision and moves the job on', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	const page = session.page;

	await page.getByRole('button', { name: 'Run the agent' }).click();

	await expect(page.getByText('Awaiting approval', { exact: true })).toBeVisible();
	const timeline = page.getByRole('list', { name: 'Timeline' });
	await expect(timeline).toContainText(
		'Flow Right Plumbing is the cheapest qualified plumbing vendor',
	);
	await expect(page.getByRole('button', { name: 'Run the agent' })).toHaveCount(0);
});

test.fails('after arriving through a link, the agent run adds its events to the timeline', async () => {
	await seedJobs();
	await session.open('/');
	const page = session.page;
	await page.getByRole('link', { name: quoting }).click();
	await expect(page.getByRole('heading', { name: quoting })).toBeVisible();

	await page.getByRole('button', { name: 'Run the agent' }).click();

	await expect(page.getByText('Awaiting approval', { exact: true })).toBeVisible();
	const timeline = page.getByRole('list', { name: 'Timeline' });
	await expect(timeline.locator(':scope > li')).toHaveCount(3);
});

test('a job that is not quoting offers no agent run', async () => {
	await seedJobs();
	await session.open(await jobPath(awaitingApproval));

	await expect(session.page.getByRole('heading', { name: awaitingApproval })).toBeVisible();
	await expect(session.page.getByRole('button', { name: 'Run the agent' })).toHaveCount(0);
});

test('a refused agent run shows an error in place', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	await refuseAgentRuns();

	await session.page.getByRole('button', { name: 'Run the agent' }).click();

	await expect(session.page.getByRole('alert')).toBeVisible();
	await expect(session.page.getByRole('heading', { name: quoting })).toBeVisible();
});

test.fails('a refused agent run shows the reason the API gave', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	await refuseAgentRuns();

	await session.page.getByRole('button', { name: 'Run the agent' }).click();

	await expect(session.page.getByRole('alert')).toContainText('The agent is busy');
});

async function refuseAgentRuns() {
	await session.page.route('**/api/jobs/*/agent', (route) =>
		route.fulfill({ status: 409, json: { error: 'The agent is busy' } }),
	);
}
