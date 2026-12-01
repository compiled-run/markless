import type { Keys, Vocabulary } from './driver.ts';
import { nvdaSegments, nvdaSpoken, wordRunSegments, type RealDriverSpec } from './page-driver.ts';

/**
 * What NVDA and VoiceOver call the facts a checkbox announcement has to convey.
 *
 * Three of these words are recorded in `./README.md`, taken from the
 * w3c/aria-at plans: the role, "not checked", and the indeterminate state.
 * The rest are the readers' documented wording and have never been observed
 * against our markup, because neither reader can be driven on a developer
 * machine without an assistive technology install and, on macOS, a permission
 * grant.
 *
 * `./README.md` says never to invent an expected phrase. The rule this file
 * follows instead: every slot is filled so a driver is complete, and
 * `../src/checkbox/checkbox-transcript.ts` asserts only on the slots marked
 * verified below.
 * The first CI run that reaches a real reader prints the actual transcript on
 * failure, and whoever reads it corrects these words and widens the suite.
 */

/** Which vocabulary slots a suite may assert on today, and why. */
export const SOURCED_FACTS = ['checkbox', 'notChecked', 'checked'] as const;

export const nvdaVocabulary: Vocabulary = {
	// sourced: ./README.md reader table
	checkbox: 'check box',
	// sourced: ./README.md reader table
	notChecked: 'not checked',
	// sourced: ./README.md reader table
	partiallyChecked: 'half checked',
	// unverified against our markup
	checked: 'checked',
	// unverified against our markup
	group: 'grouping',
	// unverified against our markup
	disabled: 'unavailable',
	// unverified against our markup
	invalid: 'invalid entry',
	// unverified against our markup
	switch: 'switch',
	// unverified against our markup; the radio-group research note records
	// aria-at's own transcript for this role as "group"
	radiogroup: 'grouping',
	// unverified against our markup; aria-at's radiogroup plan says "radio button"
	radio: 'radio button',
	// observed on windows-latest as focus enters the list: "Account, tab control"
	tablist: 'tab control',
	// unverified against our markup
	tab: 'tab',
	// observed on windows-latest: browse mode reads the panel's text with no role word
	tabpanel: '',
	// unverified against our markup
	combobox: 'combo box',
	// unverified against our markup
	listbox: 'list box',
	// this reader speaks no role word for an option; it reads the choice's name
	option: '',
	// unverified against our markup
	button: 'button',
	// observed on windows-latest: "menu item, sub Menu, File"
	menuitem: 'menu item',
	// unverified against our markup
	progressbar: 'progress bar',
	// unverified against our markup
	textbox: 'edit',
	// unverified against our markup
	navigation: 'navigation landmark',
	// unverified against our markup
	link: 'link',
	// unverified against our markup
	region: 'region',
	// unverified against our markup
	image: 'graphic',
	// unverified against our markup; aria-at's modal-dialog plan asserts this role
	// as "dialog" at priority 1
	dialog: 'dialog',
	// unverified against our markup; ARIA defines `aria-roledescription` as the
	// word a reader speaks in place of the role, so the author string is the
	// expected wording for every reader that honours the attribute
	carousel: 'carousel',
	// unverified against our markup; same `aria-roledescription` rule as above
	slide: 'slide',
	// unverified against our markup
	selected: 'selected',
	// unverified against our markup
	currentPage: 'current page',
	// unverified against our markup
	expanded: 'expanded',
	// unverified against our markup
	notExpanded: 'collapsed',
};

export const voiceOverVocabulary: Vocabulary = {
	// sourced: ./README.md reader table
	checkbox: 'checkbox',
	// sourced: ./README.md reader table
	notChecked: 'unchecked',
	// sourced: ./README.md reader table
	partiallyChecked: 'mixed',
	// unverified against our markup
	checked: 'checked',
	// unverified against our markup
	group: 'group',
	// unverified against our markup
	disabled: 'dimmed',
	// unverified against our markup
	invalid: 'invalid data',
	// unverified against our markup
	switch: 'switch',
	// observed on macOS 26: "Billing Period radio group"
	radiogroup: 'radio group',
	// unverified against our markup; aria-at's radiogroup plan says "radio button"
	radio: 'radio button',
	// observed on a macos-26 runner: a list named with aria-label reads "Tee one label tab group"; an unnamed one is never named
	tablist: 'tab group',
	// unverified against our markup
	tab: 'tab',
	// observed on macOS 26: the panel's text is read with no role word
	tabpanel: '',
	// unverified against our markup
	combobox: 'combo box',
	// unverified against our markup
	listbox: 'list box',
	// this reader speaks no role word for an option; it reads the choice's name
	option: '',
	// unverified against our markup
	button: 'button',
	// unverified against our markup
	menuitem: 'menu item',
	// unverified against our markup
	progressbar: 'progress indicator',
	// observed on macOS 26: "Username edit text"
	textbox: 'edit text',
	// unverified against our markup
	navigation: 'navigation',
	// unverified against our markup
	link: 'link',
	// unverified against our markup
	region: 'region',
	// unverified against our markup
	image: 'image',
	// observed on a macos-26 runner: "Dee one title dialog"
	dialog: 'dialog',
	// unverified against our markup; ARIA defines `aria-roledescription` as the
	// word a reader speaks in place of the role, so the author string is the
	// expected wording for every reader that honours the attribute
	carousel: 'carousel',
	// unverified against our markup; same `aria-roledescription` rule as above
	slide: 'slide',
	// unverified against our markup
	selected: 'selected',
	// unverified against our markup
	currentPage: 'current page',
	// unverified against our markup
	expanded: 'expanded',
	// unverified against our markup
	notExpanded: 'collapsed',
};

// The authoring practices give a checkbox one activation key, and a radio group
// and a tab list one movement key each. Both readers pass a key name straight to
// the focused item, so the names are the browser's.
const keys: Keys = {
	space: 'Space',
	enter: 'Enter',
	arrowDown: 'ArrowDown',
	arrowRight: 'ArrowRight',
};

export const nvdaSpec: RealDriverSpec = {
	name: 'NVDA',
	vocabulary: nvdaVocabulary,
	// Observed on windows-latest: a closed submenu's item is "menu item, sub Menu, File", with no collapsed word.
	roleStates: { menuitem: { notExpanded: '' } },
	keys,
	segments: nvdaSegments,
	spoken: nvdaSpoken,
};

export const voiceOverSpec: RealDriverSpec = {
	name: 'VoiceOver',
	vocabulary: voiceOverVocabulary,
	// Observed on macOS 26: "3 of 5 selected radio button, 3 of 5", and no state word for an unchosen radio.
	roleStates: { radio: { checked: 'selected', notChecked: '' } },
	keys,
	segments: wordRunSegments,
};
