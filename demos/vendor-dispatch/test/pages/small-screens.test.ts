import { expect, type Page } from '@playwright/test';
import { test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { createJob } from '../../server/jobs/jobs.ts';
import { createSite } from '../../server/sites.ts';
import { usePageSession } from './support/browser.ts';
import { awaitingApproval, jobPath, seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();
const unbroken = 'A'.repeat(120);

async function pageWidth(page: Page): Promise<number> {
	return await page.evaluate(() => document.documentElement.scrollWidth);
}

test('at 320 pixels wide the list and a job page fit, even with an unbroken title', async () => {
	await seedJobs();
	const site = await createSite({ name: `Site ${unbroken}`, lat: 51.5, lng: -0.1 });
	await createJob({ siteId: site.id, trade: 'roofing', title: unbroken }, testClock());
	await session.page.setViewportSize({ width: 320, height: 640 });

	await session.open('/');
	await expect(session.page.getByRole('link', { name: unbroken })).toBeVisible();
	expect(await pageWidth(session.page)).toBeLessThanOrEqual(320);

	await session.open(await jobPath(awaitingApproval));
	const approve = session.page.getByRole('button', { name: /^Approve quote from/ }).first();
	await approve.scrollIntoViewIfNeeded();
	const box = await approve.boundingBox();
	expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
	expect(await pageWidth(session.page)).toBeLessThanOrEqual(320);
});
