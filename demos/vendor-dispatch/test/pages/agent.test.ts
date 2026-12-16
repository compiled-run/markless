import { expect } from '@playwright/test';
import { test } from 'vitest';
import { systemClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { usePageSession } from './support/browser.ts';
import { jobPath, quoting, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();
const vendor = 'Flow Right Plumbing';

test('ask the agent, see its steps and proposal, then approve it from the Agent page', async () => {
	await seedJobs();
	await sql`delete from tasks`;
	await session.open(await jobPath(quoting));
	const page = session.page;
	const agent = page.getByRole('region', { name: 'Agent' });

	await page.getByRole('button', { name: 'Ask the agent now' }).click();
	await expect(agent.getByRole('status')).toContainText('Queued for the agent as task');
	await agent.getByRole('button', { name: "Run the queue's next task now" }).click();

	await expect(agent).toContainText('Proposed a vendor.', { timeout: 8_000 });
	await expect(agent.getByRole('list', { name: 'Steps the agent took' })).toBeVisible();
	await expect(page.getByText('Awaiting approval', { exact: true })).toBeVisible();

	await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Agent' }).click();
	const waiting = page.getByRole('region', { name: 'Waiting for your approval' });
	const proposal = waiting.getByRole('listitem').filter({ hasText: quoting }).first();
	await expect(proposal).toContainText(vendor);
	await proposal.getByRole('button', { name: `Approve quote from ${vendor}` }).click();

	await expect(waiting.getByRole('status')).toHaveText(`Approved the quote from ${vendor}.`);
	await expect(waiting.getByRole('listitem').filter({ hasText: quoting })).toHaveCount(0);
});

test('the jobs list marks jobs waiting on the agent and on a person', async () => {
	await seedJobs();
	await session.open('/');

	await expect(page().getByText('Agent proposal waiting for you').first()).toBeVisible();
	await expect(page().getByText('Waiting on the agent').first()).toBeVisible();
});

test('queued agent runs show on the Agent page', async () => {
	await seedJobs();
	const [job] = await sql<{ id: number }[]>`select id from jobs where title = ${quoting}`;
	await sql`
		insert into tasks (type, run_at, payload, created_at)
		values ('dispatch_agent', ${systemClock.now()}, ${sql.json({ jobId: job.id })}, ${systemClock.now()})
	`;
	await session.open('/agent');

	const queued = page().getByRole('region', { name: 'Agent runs queued' });
	await expect(queued.getByText('Agent run').first()).toBeVisible();
});

function page() {
	return session.page;
}
