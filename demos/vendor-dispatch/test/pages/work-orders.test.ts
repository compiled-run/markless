import { expect } from '@playwright/test';
import { test } from 'vitest';
import { usePageSession } from './support/browser.ts';
import { seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('a mapped work order links to the job it made', async () => {
	await seedJobs();
	await session.open('/work-orders');
	const mapped = session.page.getByRole('listitem').filter({ hasText: 'WO-1001' });

	await expect(mapped).toContainText('Mapped to a job');
	await expect(mapped.getByRole('button', { name: /Remap/ })).toBeHidden();
	await mapped.getByRole('link', { name: /^Job \d+$/ }).click();

	await expect(session.page).toHaveURL(/\/jobs\/\d+$/);
});

test('a work order that could not be mapped shows why, and Remap tries again in place', async () => {
	await seedJobs();
	await session.open('/work-orders');
	const invalid = session.page.getByRole('listitem').filter({ hasText: 'WO-1002' });
	await expect(invalid).toContainText('Could not be mapped');
	await expect(invalid).toContainText('trade_code');

	const remap = invalid.getByRole('button', {
		name: 'Remap work order facilities-portal WO-1002',
	});
	const answered = session.page.waitForResponse((response) => response.url().endsWith('/remap'));
	await remap.click();

	expect((await answered).ok()).toBe(true);
	await expect(session.page).toHaveURL(/\/work-orders$/);
	await expect(invalid).toContainText('Could not be mapped');
});
