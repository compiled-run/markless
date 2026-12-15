import { expect } from '@playwright/test';
import { test } from 'vitest';
import { usePageSession } from './support/browser.ts';
import { seedAtTheRealTime } from './support/seeded-jobs.ts';

const session = usePageSession();

test('the queue lists tasks by status with their run times, and marks the due one', async () => {
	await seedAtTheRealTime();
	await session.open('/queue');
	const pending = session.page.getByRole('region', { name: 'Pending' });

	await expect(pending.getByRole('listitem')).toHaveCount(2);
	await expect(pending.getByText('Due now')).toHaveCount(1);
	await expect(pending.getByText(/Runs at/).first()).toBeVisible();
	await expect(session.page.getByRole('region', { name: 'Done' })).toContainText('None.');
});

test('Run next task runs the due task in place and says what it ran', async () => {
	await seedAtTheRealTime();
	await session.open('/queue');

	await session.page.getByRole('button', { name: 'Run next task' }).click();

	const outcome = session.page.getByRole('status');
	await expect(outcome).toHaveText(/^Ran task \d+, Follow up an unpaid invoice\. It is done\.$/);
	const done = session.page.getByRole('region', { name: 'Done' });
	await expect(done.getByRole('listitem')).toHaveCount(1);

	await session.page.getByRole('button', { name: 'Run next task' }).click();
	await expect(outcome).toHaveText('Nothing was due, so no task ran.');
});

test('Run next task works without JavaScript', async () => {
	await seedAtTheRealTime();
	const page = await session.openWithoutScripts('/queue');

	await page.getByRole('button', { name: 'Run next task' }).click();

	await expect(page).toHaveURL(/\/queue\?ran=\d+$/);
	await expect(page.getByRole('status')).toHaveText(/It is done\.$/);
});
