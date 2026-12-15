import { expect } from '@playwright/test';
import { test } from 'vitest';
import { usePageSession } from './support/browser.ts';
import { seedJobs } from './support/seeded-jobs.ts';

const session = usePageSession();

test('each filter button is named with its chosen value', async () => {
	await seedJobs();
	await session.open('/?state=awaiting_approval');

	await expect(
		session.page.getByRole('button', { name: /^State ?, Awaiting approval$/ }),
	).toBeVisible();
	await expect(session.page.getByRole('button', { name: /^Trade ?, Any$/ })).toBeVisible();
});

test('the filter button border has at least 3:1 contrast against white', async () => {
	await seedJobs();
	await session.open('/');
	const trigger = session.page.getByRole('button', { name: /^State/ });

	const border = await trigger.evaluate((button) => getComputedStyle(button).borderTopColor);

	expect(contrastWithWhite(border)).toBeGreaterThanOrEqual(3);
});

test('in forced colours the chosen option keeps a visible mark', async () => {
	await seedJobs();
	await session.page.emulateMedia({ forcedColors: 'active' });
	await session.open('/');

	await session.page.getByRole('button', { name: /^State/ }).click();
	const chosen = session.page.getByRole('option', { name: /Any/ });
	const mark = await chosen.evaluate((option) => getComputedStyle(option, '::before').content);

	expect(mark).toBe('"✓"');
});

function contrastWithWhite(color: string): number {
	const channels = color.match(/\d+/g)?.slice(0, 3).map(Number) ?? [255, 255, 255];
	const [red = 255, green = 255, blue = 255] = channels.map((channel) => {
		const share = channel / 255;
		if (share <= 0.03928) return share / 12.92;
		return ((share + 0.055) / 1.055) ** 2.4;
	});
	const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
	return 1.05 / (luminance + 0.05);
}
