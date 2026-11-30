import type { NVDAPlaywright, VoiceOverPlaywright } from '@guidepup/playwright';
import type { Page } from '@playwright/test';
import type { Keys, RoleStates, ScreenReaderDriver, Vocabulary } from './driver.ts';

/**
 * The half of a driver a real screen reader supplies: the commands.
 *
 * `./driver.ts` is the seam every transcript expectation is written
 * against, and it takes no position on which reader is speaking. The virtual
 * lane fills it with a reader written in JavaScript that reads a container; this
 * fills it with NVDA or VoiceOver reading a served page through Playwright. The
 * expectations do not change, which is the whole point of the seam.
 */
export type RealReader = NVDAPlaywright | VoiceOverPlaywright;

export type RealDriverSpec = {
	readonly name: string;
	readonly vocabulary: Vocabulary;
	readonly roleStates?: RoleStates;
	readonly keys: Keys;
	/** Split one spoken phrase into the separate facts this reader announced. */
	segments: (phrase: string) => string[];
	spoken?: (text: string) => string;
};

/**
 * Wrap a started reader in the shared driver shape.
 *
 * `start` and `stop` are deliberately inert: the @guidepup/playwright fixture
 * owns the reader's lifetime, and a suite that started or stopped it itself
 * would fight the fixture. Everything else forwards to the real reader.
 */
export function realDriver(reader: RealReader, spec: RealDriverSpec): ScreenReaderDriver {
	return {
		name: spec.name,
		vocabulary: spec.vocabulary,
		...(spec.roleStates ? { roleStates: spec.roleStates } : {}),
		keys: spec.keys,
		segments: spec.segments,
		...(spec.spoken ? { spoken: spec.spoken } : {}),
		start: async () => {},
		stop: async () => {},
		next: () => reader.next(),
		previous: () => reader.previous(),
		press: (key) => reader.press(key),
		async reannounce() {
			// Neither reader has a "read the current item again" command that is
			// guaranteed to re-read from the live DOM, so this steps off the item
			// and back onto it - the same move the virtual driver makes.
			await reader.previous();
			await reader.next();
			return reader.lastSpokenPhrase();
		},
		// Nothing to drain over this seam: NVDA and VoiceOver follow the focus
		// themselves and speak it in their own process, and guidepup's
		// `lastSpokenPhrase()` reads the speech that came out. The virtual lane
		// needs a wait here because its reader announces from a listener inside the
		// page, one task-queue turn behind the gesture.
		settleOnFocus: () => reader.lastSpokenPhrase(),
		lastSpokenPhrase: () => reader.lastSpokenPhrase(),
		// The reader hands back its own log array, which keeps growing under the
		// caller's feet; a copy is what a test can hold on to.
		spokenPhraseLog: async () => [...(await reader.spokenPhraseLog())],
		clearSpokenPhraseLog: () => reader.clearSpokenPhraseLog(),
	};
}

/**
 * Both readers announce a run of facts about one item in a single phrase and
 * separate those facts with commas or line breaks. Splitting on anything looser
 * - spaces, say - would let "not checked" satisfy an assertion that asked for
 * "checked", which is the one failure mode a transcript suite must never have.
 */
export function commaSegments(phrase: string): string[] {
	return phrase
		.split(/[,\n]/)
		.map((segment) => segment.trim())
		.filter((segment) => segment.length > 0);
}

/** NVDA's role words for a `role="button"` that carries `aria-pressed` or `aria-haspopup`, observed on the 2026-11 nightlies. */
const NVDA_BUTTON_ROLE_WORDS = new Set(['toggle button', 'menu button']);

/**
 * NVDA's phrases split on commas like `commaSegments`, but a name can hold
 * commas of its own ("Monday, August 3, 2026"), so every run of adjacent
 * segments is a candidate too. A run always contains ", ", so it can never
 * satisfy a single-word fact such as "checked". "toggle button" and "menu
 * button" also count as the button role they are NVDA's words for.
 */
export function nvdaSegments(phrase: string): string[] {
	const parts = commaSegments(phrase);
	const facts = new Set(parts);
	for (let start = 0; start < parts.length; start++)
		for (let end = start + 2; end <= parts.length; end++) facts.add(parts.slice(start, end).join(', '));
	for (const part of parts) if (NVDA_BUTTON_ROLE_WORDS.has(part)) facts.add('button');
	return [...facts];
}

/** NVDA's words for the symbols our pages print, observed on windows-latest: "notes dot md", "80 percent", "210 degrees". */
export function nvdaSpoken(text: string): string {
	return text
		.replace(/(?<=\p{L})\.(?=\p{L})/gu, ' dot ')
		.replace(/%/g, ' percent')
		.replace(/°/g, ' degrees');
}

/**
 * VoiceOver speaks a name, its states and its role as one run of words with no
 * separator ("Checkbox Label unchecked checkbox"), and a name can hold commas of
 * its own ("Monday, August 3, 2026 toggle button"), so every contiguous run of
 * words is a candidate fact. Its negative states are single words ("unchecked",
 * "collapsed", "dimmed"); a run that starts right after "not" is still dropped,
 * so "not checked" can never satisfy "checked".
 */
export function wordRunSegments(phrase: string): string[] {
	const words = phrase.split(/\s+/).filter((word) => word.length > 0);
	const runs = new Set<string>();
	for (let start = 0; start < words.length; start++) {
		if (start > 0 && words[start - 1]!.replace(/,$/, '').toLowerCase() === 'not') continue;
		for (let end = start + 1; end <= words.length; end++)
			runs.add(words.slice(start, end).join(' ').replace(/,$/, ''));
	}
	return [...runs];
}

/**
 * Put the reading cursor on the section the page's URL fragment names.
 *
 * Entering web content starts the cursor at the top of the document, and the
 * gallery holds every family; VoiceOver's cursor and NVDA's browse-mode caret
 * follow keyboard focus, so focusing the section starts the walk where the family is.
 */
export async function startAtFragment(page: Page): Promise<void> {
	const id = decodeURIComponent(new URL(page.url()).hash.slice(1));
	if (!id) throw new Error(`${page.url()} names no section to start reading at.`);
	await page.locator(`[id="${id}"]`).evaluate((section: HTMLElement) => {
		section.tabIndex = -1;
		section.focus();
	});
}
