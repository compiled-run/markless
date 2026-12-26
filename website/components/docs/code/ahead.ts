// What the editor wrote for the reader and may still act on: text just after the caret that typing may step over, or a block's header with its body to Tab into. Nothing else is typed over.
import type { EditAction, EditState } from './edit-commands.ts';

/**
 * The editor's own text from `at`, as `segments` (a tag's `>`, then its closing tag); the caret has
 * stepped over the first `matched` characters. `from` is where the reader's typing in front of it
 * began, and `opened` says the reader's last key was a `<` typed right before it.
 */
export type Ahead = {
	readonly kind: 'ahead';
	readonly from: number;
	readonly at: number;
	readonly matched: number;
	readonly segments: readonly string[];
	readonly opened: boolean;
};

/** An accepted block whose header, from `start` to the `{` at `end`, the reader is filling; Tab or Enter there moves the caret to `stop` in its body. */
export type Snippet = { readonly kind: 'snippet'; readonly start: number; readonly end: number; readonly stop: number };

/** The editor's one record of what it wrote for the reader, or undefined once the caret leaves it. */
export type Written = Ahead | Snippet | undefined;

const text = (ahead: Ahead) => ahead.segments.join('');

/** Whether what the editor wrote still holds the caret: the text ahead intact before it, or the caret in the block's header. */
export function holds(written: Written, state: EditState): boolean {
	if (!written) return false;
	if (written.kind === 'ahead') return aheadHolds(written, state);
	return state.selectionStart >= written.start && state.selectionEnd <= written.end && written.end < written.stop;
}

/** Tab or Enter in a block's header: the caret moves to the block's body, and the snippet is over. */
export function snippetKey(state: EditState, written: Written, key: string): EditAction | undefined {
	if (written?.kind !== 'snippet' || (key !== 'Tab' && key !== 'Enter') || !holds(written, state)) return undefined;
	return { select: { start: written.stop, end: written.stop } };
}

/** Whether `ahead` still sits intact in `state` with the caret in front of it or inside what it stepped over. */
export function aheadHolds(ahead: Ahead, state: EditState): boolean {
	const caret = state.selectionEnd;
	const whole = text(ahead);
	return (
		state.selectionStart === caret &&
		caret >= ahead.from &&
		caret <= ahead.at + ahead.matched &&
		state.value.slice(ahead.at, ahead.at + whole.length) === whole
	);
}

/** The text ahead once the editor wrote `tail` after the caret; a tag's `>` is its own segment, and text already ahead stays behind it. */
export function aheadOf(tail: string, state: EditState, existing?: Written): Written {
	const caret = state.selectionEnd;
	if (!tail || state.value.slice(caret, caret + tail.length) !== tail) return existing;
	const segments = tail.length > 1 && tail.startsWith('>') ? ['>', tail.slice(1)] : [tail];
	const behind = existing?.kind === 'ahead' && existing.matched === 0 && existing.at === caret + tail.length ? existing.segments : [];
	return { kind: 'ahead', from: caret, at: caret, matched: 0, segments: [...segments, ...behind], opened: false };
}

/** What a typed `key` does to the text ahead: step over its next character, put back what it stepped over before a different key, or nothing. */
export function typeOver(state: EditState, ahead: Ahead, key: string): { action: EditAction; ahead: Ahead | undefined } | undefined {
	if (!aheadHolds(ahead, state)) return undefined;
	const caret = state.selectionEnd;
	if (caret !== ahead.at + ahead.matched) return undefined;
	const [first, ...rest] = ahead.segments as [string, ...string[]];
	const step = { select: { start: caret + 1, end: caret + 1 } };
	// `<` then `/` starts the closing tag the editor wrote: the reader's `<` becomes that tag's.
	if (ahead.opened && ahead.matched === 0 && key === '/' && first.startsWith('</'))
		return {
			action: { patch: { value: '', start: caret - 1, end: caret, mode: 'start' }, ...step },
			ahead: { ...ahead, at: caret - 1, matched: 2, opened: false },
		};
	// A `<` may start a nested tag, so it is typed as usual and the tag list opens; only the `/` after it says otherwise.
	if (key === '<' && ahead.matched === 0 && first.startsWith('</')) return undefined;
	if (first[ahead.matched] === key) {
		const matched = ahead.matched + 1;
		if (matched < first.length) return { action: step, ahead: { ...ahead, matched, opened: false } };
		const next = rest.length > 0 ? { ...ahead, at: ahead.at + first.length, matched: 0, segments: rest, opened: false } : undefined;
		return { action: step, ahead: next };
	}
	if (ahead.matched === 0) return undefined;
	return {
		action: { patch: { value: key + first.slice(0, ahead.matched), start: caret, end: caret, mode: 'start' }, ...step },
		ahead: { ...ahead, at: caret + 1, matched: 0, opened: false },
	};
}

/** What the editor wrote, after the reader's own edit turned `before` into `state`: moved along by an edit in front of the text ahead or inside a block's header, else forgotten. */
export function followEdit(written: Written, before: string, state: EditState): Written {
	if (!written) return undefined;
	const after = state.value;
	// The edit ends at the caret when the text after it is unchanged; else the longest common suffix, so an insertion at the text ahead lands in front of it.
	let suffix = after.length - state.selectionEnd;
	if (suffix > before.length || before.slice(before.length - suffix) !== after.slice(state.selectionEnd)) {
		suffix = 0;
		while (suffix < before.length && suffix < after.length && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
	}
	let prefix = 0;
	while (prefix < before.length - suffix && prefix < after.length - suffix && before[prefix] === after[prefix]) prefix++;
	const oldEnd = before.length - suffix;
	const delta = after.length - before.length;
	if (written.kind === 'snippet') {
		if (prefix <= written.start || oldEnd > written.end) return undefined;
		const moved: Snippet = { ...written, end: written.end + delta, stop: written.stop + delta };
		return holds(moved, state) ? moved : undefined;
	}
	const ahead = written;
	if (ahead.matched > 0 || prefix < ahead.from || oldEnd > ahead.at) return undefined;
	const inserted = after.slice(prefix, after.length - suffix);
	const next: Ahead = {
		...ahead,
		at: ahead.at + delta,
		opened: inserted === '<' && prefix === oldEnd && oldEnd === ahead.at,
	};
	return aheadHolds(next, state) ? next : undefined;
}
