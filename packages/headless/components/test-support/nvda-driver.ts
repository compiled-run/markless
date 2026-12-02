import { nvdaTest as guidepupNvdaTest, type NVDAPlaywright } from '@guidepup/playwright';
import type { Page } from '@playwright/test';
import type { ScreenReaderDriver } from './driver.ts';
import { realDriver, startAtFragment } from './page-driver.ts';
import { nvdaSpec } from './vocabularies.ts';

type Mode = 'browse' | 'focus';

// NVDA's own reply to its browse/focus toggle (NVDA+Space).
const MODE_WORDS: Record<Mode, string> = { browse: 'browse mode', focus: 'focus mode' };
const OTHER: Record<Mode, Mode> = { browse: 'focus', focus: 'browse' };

// Keys NVDA passes to the page in either mode, so they never need a mode of their own.
const PASSED_IN_EITHER_MODE = new Set(['Escape', 'Tab']);
// Keys browse mode spends on the item under the reading cursor, which is how a person activates what they just read.
const ACTIVATES_IN_BROWSE_MODE = new Set(['Enter', 'Space']);

/**
 * NVDA, driven the way a person drives it in a browser.
 *
 * Reading commands run in browse mode, where the arrow keys move the reading
 * cursor. Once a control holds the focus and `settleOnFocus()` has been asked
 * about it, keys run in focus mode, where they reach that control: the switch a
 * person makes with NVDA+Space when NVDA has not made it for them, which it
 * does on its own for a slider or a tab but not for a focusable separator or a
 * group. Enter and Space before any such focus activate the item under the
 * reading cursor, as they do for a person reading in browse mode.
 *
 * Which mode NVDA is in is read from what it says when toggled, never assumed:
 * a focus move can switch it by itself.
 */
export function nvdaDriver(nvda: NVDAPlaywright): ScreenReaderDriver {
	const base = realDriver(nvda, nvdaSpec);
	let mode: Mode | undefined;
	let operating = false;
	let sinceLastRead: string[] = [];
	let settled: string | undefined;

	async function ensureMode(want: Mode) {
		if (mode === want) return;
		for (let toggle = 0; toggle < 2; toggle++) {
			await nvda.perform(nvda.keyboardCommands.toggleBetweenBrowseAndFocusMode);
			const said = (await nvda.lastSpokenPhrase()).toLowerCase();
			if (said.includes(MODE_WORDS[want])) {
				mode = want;
				return;
			}
			if (!said.includes(MODE_WORDS[OTHER[want]]))
				throw new Error(`NVDA answered its browse/focus toggle with "${said}", which names neither mode.`);
		}
		throw new Error(`NVDA never reached ${MODE_WORDS[want]} in two toggles.`);
	}

	async function beforeReading() {
		operating = false;
		sinceLastRead = [];
		settled = undefined;
		await ensureMode('browse');
	}

	return {
		...base,
		async next() {
			await beforeReading();
			await nvda.next();
		},
		async previous() {
			await beforeReading();
			await nvda.previous();
		},
		async reannounce() {
			await beforeReading();
			await nvda.previous();
			await nvda.next();
			return nvda.lastSpokenPhrase();
		},
		async press(key) {
			if (operating) await ensureMode('focus');
			else if (!PASSED_IN_EITHER_MODE.has(key))
				await ensureMode(ACTIVATES_IN_BROWSE_MODE.has(key) ? 'browse' : 'focus');
			// Everything the key set off, not only its first utterance: a trigger that opens a dialog is
			// spoken first and the dialog it moved the focus into after it.
			settled = undefined;
			await nvda.press(key, { capture: true });
			sinceLastRead.push(...(await nvda.lastSpokenPhrase()).split('. '));
			// A focus move NVDA follows in browse mode can switch it to focus mode by itself; one set by hand stays.
			if (mode === 'browse') mode = undefined;
		},
		/**
		 * Asks NVDA what holds the focus (NVDA+Tab), which also waits for NVDA to
		 * have taken the focus move in, and answers with that report after
		 * whatever the gestures since the last one made it say. Until the next
		 * command that is also the last thing NVDA said.
		 */
		async settleOnFocus() {
			// A second NVDA+Tab straight after the first spells the name out, and nothing has moved in between.
			if (settled !== undefined) return settled;
			operating = true;
			if (mode === 'browse') mode = undefined;
			await nvda.perform(nvda.keyboardCommands.reportCurrentFocus);
			settled = [...sinceLastRead, await nvda.lastSpokenPhrase()].join('\n');
			sinceLastRead = [];
			return settled;
		},
		async lastSpokenPhrase() {
			return settled ?? nvda.lastSpokenPhrase();
		},
	};
}

/**
 * The guidepup NVDA test, with NVDA set up the way these transcripts read.
 *
 * Screen layout off: NVDA's default reads every control on one visual line as
 * one phrase ("toggle button, pressed, Left, toggle button, not pressed,
 * Center"), so a state word from one item could answer for its neighbour; off,
 * each control is its own line, the item-by-item reading the other lanes have.
 * Mode changes spoken rather than beeped, so the driver can hear which mode it is in.
 */
export const nvdaTest = guidepupNvdaTest.extend({
	nvdaStartOptions: {
		capture: 'initial',
		settings: { virtualBuffers: { useScreenLayout: false, passThroughAudioIndication: false } },
	},
});

/** Enter the page with NVDA at the section the page's URL fragment names, and hand back the driver. */
export async function nvdaAtSection(nvda: NVDAPlaywright, page: Page): Promise<ScreenReaderDriver> {
	// The cursor starts wherever the browser chrome left it, so the walk would otherwise cover the app window's toolbar.
	await nvda.navigateToWebContent();
	await startAtFragment(page);
	const driver = nvdaDriver(nvda);
	// The focus puts the caret inside the section without NVDA naming the groups around it; reading in from the line before does.
	await driver.previous();
	return driver;
}
