import { expect } from '@playwright/test';
import { test } from 'vitest';
import { systemClock } from '../../server/clock.ts';
import { handlers } from '../../server/queue-handlers.ts';
import { runNext } from '../../server/queue.ts';
import { usePageSession } from './support/browser.ts';
import { awaitingApproval, jobPath, quoting, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('Run the agent queues a run; once the worker runs it the job shows the decision', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	const page = session.page;

	await queueRunAndWork();
	await page.reload();

	await expect(page.getByText('Awaiting approval', { exact: true })).toBeVisible();
	const timeline = page.getByRole('list', { name: 'Timeline' });
	await expect(timeline).toContainText('Flow Right Plumbing is the cheapest eligible quote');
	await expect(page.getByRole('button', { name: 'Run the agent' })).toHaveCount(0);
});

test.fails('after a link click, an agent run adds its events to the timeline', async () => {
	await seedJobs();
	await session.open('/');
	const page = session.page;
	await page.getByRole('link', { name: quoting }).click();
	await expect(page.getByRole('heading', { name: quoting })).toBeVisible();

	await queueRunAndWork();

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

test('a refused agent run shows the reason the API gave', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	await refuseAgentRuns();

	await session.page.getByRole('button', { name: 'Run the agent' }).click();

	await expect(session.page.getByRole('alert')).toContainText('The agent is busy');
});

async function queueRunAndWork() {
	const queued = session.page.waitForResponse('**/api/jobs/*/agent');
	await session.page.getByRole('button', { name: 'Run the agent' }).click();
	expect((await queued).status()).toBe(202);

	let ran = await runNext(handlers, systemClock);
	while (ran) ran = await runNext(handlers, systemClock);
}

async function refuseAgentRuns() {
	await session.page.route('**/api/jobs/*/agent', (route) =>
		route.fulfill({ status: 409, json: { message: 'The agent is busy' } }),
	);
}
