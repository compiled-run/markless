import { describe, expect, it } from 'vitest';
import { aheadHolds, aheadOf, followEdit, snippetKey, typeOver, type Ahead, type Written } from './ahead.ts';
import { applyEdit, type EditState } from './edit-commands.ts';

/** `|` marks the caret; the text after it up to `tail`'s length is the editor's own. */
function start(marked: string, tail: string) {
	const caret = marked.indexOf('|');
	const state: EditState = { value: marked.replace('|', ''), selectionStart: caret, selectionEnd: caret };
	return { state, ahead: aheadOf(tail, state) as Ahead | undefined };
}

/** Types each key as the editor does: a step over the text ahead, else the browser's own insert followed by the text ahead. */
function type(from: { state: EditState; ahead: Ahead | undefined }, keys: string) {
	let { state, ahead } = from;
	for (const key of keys) {
		const over = ahead && typeOver(state, ahead, key);
		if (over) {
			state = applyEdit(state, over.action);
			ahead = over.ahead;
			continue;
		}
		const before = state.value;
		state = applyEdit(state, { patch: { value: key, start: state.selectionStart, end: state.selectionEnd, mode: 'end' } });
		ahead = followEdit(ahead, before, state) as Ahead | undefined;
	}
	return { state, ahead };
}

const shown = ({ state }: { state: EditState }) =>
	state.value.slice(0, state.selectionEnd) + '|' + state.value.slice(state.selectionEnd);

describe('typing over the text the editor wrote', () => {
	it('keeps attributes typed after an accepted tag as attributes, and steps over its > and closing tag', () => {
		const accepted = start('<span|></span>', '></span>');
		const opened = type(accepted, ' class="basket">');
		expect(shown(opened)).toBe('<span class="basket">|</span>');
		const closed = type(opened, 'Hi</span>');
		expect(shown(closed)).toBe('<span class="basket">Hi</span>|');
		expect(closed.ahead).toBeUndefined();
	});

	it('never doubles a closing tag the reader types themselves', () => {
		expect(shown(type(start('<p>|</p>', '</p>'), 'Fresh beans</p>'))).toBe('<p>Fresh beans</p>|');
	});

	it('keeps a nested tag the reader starts with < as theirs', () => {
		expect(shown(type(start('<p>|</p>', '</p>'), '<b>'))).toBe('<p><b>|</p>');
	});

	it('puts back what it stepped over when the reader goes on differently', () => {
		expect(shown(type(start('<p>|</p>', '</p>'), '</b>'))).toBe('<p></b>|</p>');
		expect(shown(type(start('<img| />', ' />'), ' src="a"'))).toBe('<img src="a"| />');
		expect(shown(type(start('<img| />', ' />'), ' />'))).toBe('<img />|');
	});

	it('steps over tags nested inside one another, inner first', () => {
		const outer = start('<p>|</p>', '</p>');
		const typed = type(outer, '<b');
		const caret = typed.state.selectionEnd;
		const written = applyEdit(typed.state, { patch: { value: '></b>', start: caret, end: caret, mode: 'start' }, select: { start: caret + 1, end: caret + 1 } });
		const inner = { state: written, ahead: aheadOf('</b>', written, followEdit(typed.ahead, typed.state.value, written)) as Ahead | undefined };
		expect(inner.ahead?.segments).toEqual(['</b>', '</p>']);
		expect(shown(type(inner, 'x</b></p>'))).toBe('<p><b>x</b></p>|');
	});

	it('forgets it once the caret leaves or an edit lands before or inside it', () => {
		const { state, ahead } = start('<span|></span>', '></span>');
		const held: Written = ahead;
		expect(aheadHolds(ahead!, { ...state, selectionStart: 2, selectionEnd: 2 })).toBe(false);
		expect(aheadHolds(ahead!, { ...state, selectionStart: 5, selectionEnd: 7 })).toBe(false);
		const before = state.value;
		expect(followEdit(held, before, { value: `x${before}`, selectionStart: 6, selectionEnd: 6 })).toBeUndefined();
		expect(followEdit(held, before, { value: '<span></spn>', selectionStart: 5, selectionEnd: 5 })).toBeUndefined();
	});

	it('steps over nothing it did not write', () => {
		const state: EditState = { value: '<p class="x"></p>', selectionStart: 12, selectionEnd: 12 };
		expect(aheadOf('', state)).toBeUndefined();
		expect(aheadOf('>', { ...state, selectionStart: 3, selectionEnd: 3 })).toBeUndefined();
	});
});

describe('a block’s header, then its body', () => {
	const value = '@if (true) {\n\t\n}';
	const snippet: Written = { kind: 'snippet', start: 0, end: value.indexOf('{'), stop: value.indexOf('\t') + 1 };

	it('moves the caret into the body on Tab or Enter while the header holds it, after the reader typed the condition', () => {
		const typed: EditState = { value: value.replace('true', 'cart > 0'), selectionStart: 13, selectionEnd: 13 };
		const moved = followEdit(snippet, value, typed);
		expect(moved).toMatchObject({ end: typed.value.indexOf('{'), stop: typed.value.indexOf('\t') + 1 });
		for (const key of ['Tab', 'Enter']) expect(snippetKey(typed, moved, key)?.select).toEqual({ start: typed.value.indexOf('\t') + 1, end: typed.value.indexOf('\t') + 1 });
		expect(snippetKey(typed, moved, 'a')).toBeUndefined();
	});

	it('is over once the caret leaves the header or an edit lands outside it, so Tab indents as usual', () => {
		expect(snippetKey({ value, selectionStart: 15, selectionEnd: 15 }, snippet, 'Tab')).toBeUndefined();
		expect(followEdit(snippet, value, { value: `x${value}`, selectionStart: 1, selectionEnd: 1 })).toBeUndefined();
	});
});
