import { expect } from '@playwright/test';
import { test } from 'vitest';
import { systemClock } from '../../server/clock.ts';
import { handlers } from '../../server/tasks/handlers.ts';
import { runNext } from '../../server/tasks/queue.ts';
import { usePageSession } from './support/browser.ts';
import { awaitingApproval, jobPath, quoting, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('Ask the agent now queues a run; once the worker runs it the job shows the decision', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	const page = session.page;

	await queueRunAndWork();
	await page.reload();

	await expect(page.getByText('Awaiting approval', { exact: true })).toBeVisible();
	const timeline = page.getByRole('list', { name: 'Timeline' });
	await expect(timeline).toContainText('Flow Right Plumbing is the cheapest eligible quote');
	await expect(page.getByRole('button', { name: 'Ask the agent now' })).toHaveCount(0);
});

// Open framework bug: a row holding @switch cannot be built after an in-place navigation (mint).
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
	await expect(session.page.getByRole('button', { name: 'Ask the agent now' })).toHaveCount(0);
});

test('a refused request says why, beside the button, and keeps focus there', async () => {
	await seedJobs();
	await session.open(await jobPath(quoting));
	await refuseAgentRuns();

	await session.page.getByRole('button', { name: 'Ask the agent now' }).click();

	const said = 'The agent was not asked: The agent is busy.';
	await expect(session.page.getByRole('status').filter({ hasText: 'was not asked' })).toHaveText(
		said,
	);
	await expect(session.page.getByRole('alert')).toHaveCount(0);
	await expect(session.page.getByRole('heading', { name: quoting })).toBeVisible();
	await expect(session.page.locator('.agent')).toBeFocused();
});

async function queueRunAndWork() {
	const queued = session.page.waitForResponse('**/api/jobs/*/agent');
	await session.page.getByRole('button', { name: 'Ask the agent now' }).click();
	expect((await queued).status()).toBe(202);

	let ran = await runNext(handlers, systemClock);
	while (ran) ran = await runNext(handlers, systemClock);
}

async function refuseAgentRuns() {
	await session.page.route('**/api/jobs/*/agent', (route) =>
		route.fulfill({ status: 409, json: { message: 'The agent is busy' } }),
	);
}
