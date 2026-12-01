import { expect, type Page } from '@playwright/test';
import { FAMILY_ANCHORS } from '../../../sr-app/preview-server.ts';
import { missingFacts, readUntil, type ScreenReaderDriver } from '../../test-support/driver.ts';
import { GALLERY_WALK_LIMIT } from '../../test-support/gallery-walk.ts';

/**
 * Expectations are `Conveys` facts rather than any reader's wording, so this file
 * runs unchanged against NVDA and VoiceOver.
 */

const CHANGE_TIMEOUT_MS = 15_000;
const OPTIONS = ['Apple', 'Banana', 'Cherry'] as const;

// Enter rather than an arrow: a real reader is in its own reading mode, and
// activating the item under the cursor is the one gesture that reaches the page
// in both readers' default mode.
export async function readSelectTranscript(sr: ScreenReaderDriver, page: Page) {
	const section = page.locator(`#${FAMILY_ANCHORS.select.slice(2)}`);
	const trigger = section.getByRole('button', { name: 'Favorite Fruit' });

	const collapsed = await readUntil(
		sr,
		{ role: 'button', name: 'Favorite Fruit' },
		GALLERY_WALK_LIMIT,
	);
	expect(
		missingFacts(sr, collapsed, {
			role: 'button',
			name: 'Favorite Fruit',
			state: ['notExpanded'],
		}),
		`${sr.name} announced "${collapsed}"`,
	).toEqual([]);

	await sr.press(sr.keys.enter);
	await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: CHANGE_TIMEOUT_MS });
	// A reader's Enter is a click with a count, and it still hands focus into the list.
	await expect(page.locator('[role="option"]:focus')).toHaveCount(1, { timeout: CHANGE_TIMEOUT_MS });
	const landed = await sr.settleOnFocus();
	expect(missingFacts(sr, landed, { role: 'option' }), `${sr.name} announced "${landed}"`).toEqual([]);

	// A closed listbox keeps its options out of the tree, so hearing all three by
	// name is the proof the popup opened for the reader and not only for the DOM.
	// The arrows walk them, as a person does: NVDA's browse mode reads a list box
	// as one control and never steps into its options.
	const focusedOption = page.locator('[role="option"]:focus');
	for (const [index, option] of OPTIONS.entries()) {
		if (index > 0) await sr.press(sr.keys.arrowDown);
		await expect(focusedOption).toHaveAccessibleName(option, { timeout: CHANGE_TIMEOUT_MS });
		const heard = await sr.settleOnFocus();
		expect(missingFacts(sr, heard, { role: 'option', name: option }), `${sr.name} announced "${heard}"`).toEqual([]);
	}
}
