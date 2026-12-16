import { expect } from '@playwright/test';
import { test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { createJob } from '../../server/jobs/jobs.ts';
import { createSite } from '../../server/sites.ts';
import { usePageSession } from './support/browser.ts';

const session = usePageSession();

async function createJobs(count: number, trade: 'plumbing' | 'roofing') {
	const site = await createSite({ name: `Depot for ${trade}`, lat: 51.5, lng: -0.1 });
	for (let number = 1; number <= count; number++) {
		await createJob({ siteId: site.id, trade, title: `${trade} job ${number}` }, testClock());
	}
}

test('the list shows the newest jobs first and pages back through the rest', async () => {
	await createJobs(25, 'plumbing');
	await session.open('/');
	const rows = session.page.getByRole('list', { name: 'Jobs, newest first' }).getByRole('link');

	await expect(rows).toHaveCount(20);
	await expect(rows.first()).toHaveText('plumbing job 25');

	await session.page.getByRole('link', { name: 'Older jobs' }).click();
	await expect(rows).toHaveCount(5);
	await expect(rows.first()).toHaveText('plumbing job 5');
	await expect(session.page).toHaveURL(/\?before=\d+$/);
	await expect(session.page.getByRole('link', { name: 'Older jobs' })).toHaveCount(0);

	await session.page.getByRole('link', { name: 'Newest jobs' }).click();
	await expect(rows.first()).toHaveText('plumbing job 25');
});

test('paging keeps the chosen filters in the address', async () => {
	await createJobs(22, 'roofing');
	await createJobs(3, 'plumbing');
	await session.open('/?trade=roofing');

	await session.page.getByRole('link', { name: 'Older jobs' }).click();

	await expect(session.page).toHaveURL(/\?trade=roofing&before=\d+$/);
	const rows = session.page.getByRole('list', { name: 'Jobs, newest first' }).getByRole('link');
	await expect(rows).toHaveText(['roofing job 2', 'roofing job 1']);
});
