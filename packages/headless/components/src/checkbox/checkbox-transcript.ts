import { expect, type Page } from '@playwright/test';
import { FAMILY_ANCHORS } from '../../../sr-app/preview-server.ts';
import {
	missingFacts,
	readUntil,
	type Conveys,
	type ScreenReaderDriver,
} from '../../test-support/driver.ts';
import { GALLERY_WALK_LIMIT } from '../../test-support/gallery-walk.ts';

/**
 * Expectations are `Conveys` facts rather than any reader's wording, so this file
 * runs unchanged against NVDA and VoiceOver. It covers the two aria-at steps
 * whose reader wording is recorded: reading an unchecked box, and reading it
 * again after Space.
 */

const BOX = 'Checkbox Label';

export const unchecked: Conveys = {
	role: 'checkbox',
	name: BOX,
	state: ['notChecked'],
};

export const checked: Conveys = {
	role: 'checkbox',
	name: BOX,
	state: ['checked'],
};

export async function readCheckboxTranscript(
	sr: ScreenReaderDriver,
	page: Page,
	options: { readonly changeTimeoutMs: number },
) {
	const box = page.locator(`#${FAMILY_ANCHORS.checkbox.slice(2)}`).getByRole('checkbox', { name: BOX });

	// The walk starts at this family's section, so the first checkbox it meets is this one, not the checklist's.
	const announcement = await readUntil(sr, { role: 'checkbox', state: ['notChecked'] }, GALLERY_WALK_LIMIT);
	expect(
		missingFacts(sr, announcement, { role: 'checkbox', state: ['notChecked'] }),
		`${sr.name} announced "${announcement}"`,
	).toEqual([]);

	// NVDA's browse mode reads the visible label as its own line, so the name is heard with the box once it has focus.
	await box.focus();
	const focused = await sr.settleOnFocus();
	expect(missingFacts(sr, focused, unchecked), `${sr.name} announced "${focused}"`).toEqual([]);

	await sr.press(sr.keys.space);
	await expect(box).toBeChecked({ timeout: options.changeTimeoutMs });
	await expect
		.poll(async () => missingFacts(sr, await sr.settleOnFocus(), checked), { timeout: options.changeTimeoutMs })
		.toEqual([]);
}
