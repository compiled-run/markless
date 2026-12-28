import { expect, test } from 'vitest';
import {
	marklessBeginFocusCommit,
	marklessEndFocusCommit,
	marklessHandleFocusReader,
} from '../src/resume-events.ts';
import type { ResumeElementHandleValue } from '../src/resume-types.ts';

/**
 * Dispatches overlap. A menubar item opens its surface by dispatching a
 * synthetic key event into it, so a second focus-commit window is open inside
 * the first, and an overlay reopened under a storm of gestures has two windows
 * open with neither nested cleanly inside the other. Each window holds the focus
 * its own handler was refused, and only its own commit lands it.
 *
 * The fakes refuse focus the way a hidden or inert target does: silently,
 * leaving the active element where it was.
 */

type FakeDocument = { activeElement: unknown; body?: unknown };

type FakeElement = {
	readonly name: string;
	hidden: boolean;
	isConnected: boolean;
	readonly ownerDocument: FakeDocument;
	focus: (options?: { readonly preventScroll?: boolean }) => void;
};

function makeElement(name: string, owner: FakeDocument, hidden = true): FakeElement {
	const element: FakeElement = {
		name,
		hidden,
		isConnected: true,
		ownerDocument: owner,
		focus() {
			if (!element.hidden) owner.activeElement = element;
		},
	};
	return element;
}

/** Hands the element out the way a dispatch's handle reader does, shim and all. */
function handOut(element: FakeElement): FakeElement {
	const read = marklessHandleFocusReader(() => element as unknown as ResumeElementHandleValue);
	return read(element.name) as unknown as FakeElement;
}

test('a nested dispatch’s hold does not displace the dispatch that opened it', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const outerTarget = makeElement('outer', owner);
	const innerTarget = makeElement('inner', owner);

	const outer = marklessBeginFocusCommit();
	handOut(outerTarget).focus();

	// The outer handler dispatches a synthetic event, which opens its own window.
	const inner = marklessBeginFocusCommit();
	handOut(innerTarget).focus();
	innerTarget.hidden = false;
	marklessEndFocusCommit(inner);
	expect(owner.activeElement).toBe(innerTarget);

	outerTarget.hidden = false;
	marklessEndFocusCommit(outer);
	expect(owner.activeElement).toBe(outerTarget);
});

test('two overlapping dispatches each replay their own hold on their own commit', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const first = makeElement('first', owner);
	const second = makeElement('second', owner);

	const dispatchA = marklessBeginFocusCommit();
	handOut(first).focus();
	const dispatchB = marklessBeginFocusCommit();
	handOut(second).focus();

	first.hidden = false;
	marklessEndFocusCommit(dispatchA);
	expect(owner.activeElement).toBe(first);

	second.hidden = false;
	marklessEndFocusCommit(dispatchB);
	expect(owner.activeElement).toBe(second);
});

test('a dispatch that ends holding nothing leaves another dispatch’s hold alone', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const target = makeElement('target', owner);

	const quiet = marklessBeginFocusCommit();
	const holding = marklessBeginFocusCommit();
	handOut(target).focus();

	marklessEndFocusCommit(quiet);
	expect(owner.activeElement).toBe('body');

	target.hidden = false;
	marklessEndFocusCommit(holding);
	expect(owner.activeElement).toBe(target);
});

// A handler that awaits is still running when a press made meanwhile has come and gone, so what it focuses next is still its own.
test('a dispatch that closed leaves the one still running its hold', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const target = makeElement('target', owner);

	const outer = marklessBeginFocusCommit();
	marklessEndFocusCommit(marklessBeginFocusCommit());

	handOut(target).focus();
	target.hidden = false;
	marklessEndFocusCommit(outer);

	expect(owner.activeElement).toBe(target);
});

test('once every dispatch has closed, a refused focus is held by none', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const target = makeElement('target', owner);

	marklessEndFocusCommit(marklessBeginFocusCommit());
	handOut(target).focus();
	target.hidden = false;
	marklessEndFocusCommit(marklessBeginFocusCommit());

	expect(owner.activeElement).toBe('body');
});

test('within one dispatch the last refused focus is the one that lands', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const early = makeElement('early', owner);
	const late = makeElement('late', owner);

	const dispatch = marklessBeginFocusCommit();
	handOut(early).focus();
	handOut(late).focus();

	early.hidden = false;
	late.hidden = false;
	marklessEndFocusCommit(dispatch);

	expect(owner.activeElement).toBe(late);
});

test('a hold whose target left the document is skipped without touching another dispatch’s', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const detached = makeElement('detached', owner);
	const kept = makeElement('kept', owner);

	const dropping = marklessBeginFocusCommit();
	handOut(detached).focus();
	const landing = marklessBeginFocusCommit();
	handOut(kept).focus();

	detached.hidden = false;
	detached.isConnected = false;
	marklessEndFocusCommit(dropping);
	expect(owner.activeElement).toBe('body');

	kept.hidden = false;
	marklessEndFocusCommit(landing);
	expect(owner.activeElement).toBe(kept);
});

test('a focus that took is not replayed at the commit', () => {
	const owner: FakeDocument = { activeElement: 'body' };
	const taken = makeElement('taken', owner, false);
	const other = makeElement('other', owner, false);

	const dispatch = marklessBeginFocusCommit();
	handOut(taken).focus();
	owner.activeElement = other;
	marklessEndFocusCommit(dispatch);

	expect(owner.activeElement).toBe(other);
});

// A commit that re-inserts the row it kept takes the focused node out of the
// document on the way, and the browser answers that by resetting to the body -
// so a focus that took is lost exactly as a refused one is.
test('a focus the commit dropped to the body is re-landed', () => {
	const body = { name: 'body' };
	const owner: FakeDocument = { activeElement: body, body };
	const landed = makeElement('landed', owner, false);

	const dispatch = marklessBeginFocusCommit();
	handOut(landed).focus();
	expect(owner.activeElement).toBe(landed);

	owner.activeElement = body;
	marklessEndFocusCommit(dispatch);

	expect(owner.activeElement).toBe(landed);
});

test('a focus the commit dropped is not re-landed onto a node the commit removed', () => {
	const body = { name: 'body' };
	const owner: FakeDocument = { activeElement: body, body };
	const gone = makeElement('gone', owner, false);

	const dispatch = marklessBeginFocusCommit();
	handOut(gone).focus();
	owner.activeElement = body;
	gone.isConnected = false;
	marklessEndFocusCommit(dispatch);

	expect(owner.activeElement).toBe(body);
});

// A handler that writes a bound value and then focuses the field must not hand
// the user a focused field still showing the old text.
function makeField(name: string, owner: FakeDocument, hidden = false): FakeElement {
	return Object.assign(makeElement(name, owner, hidden), { tagName: 'INPUT' });
}

test('a field focused while the dispatch has uncommitted writes is focused only after the commit', () => {
	const body = { name: 'body' };
	const owner: FakeDocument = { activeElement: body, body };
	const field = makeField('field', owner);
	let pending = true;

	const dispatch = marklessBeginFocusCommit(() => pending);
	handOut(field).focus();
	expect(owner.activeElement).toBe(body);

	pending = false;
	marklessEndFocusCommit(dispatch);
	expect(owner.activeElement).toBe(field);
});

test('a field focused with nothing waiting on the commit is focused at once', () => {
	const body = { name: 'body' };
	const owner: FakeDocument = { activeElement: body, body };
	const field = makeField('field', owner);

	const dispatch = marklessBeginFocusCommit(() => false);
	handOut(field).focus();
	expect(owner.activeElement).toBe(field);
	marklessEndFocusCommit(dispatch);
	expect(owner.activeElement).toBe(field);
});

test('a control with no text of its own is focused at once even with writes waiting', () => {
	const body = { name: 'body' };
	const owner: FakeDocument = { activeElement: body, body };
	const button = makeElement('button', owner, false);

	const dispatch = marklessBeginFocusCommit(() => true);
	handOut(button).focus();
	expect(owner.activeElement).toBe(button);
	marklessEndFocusCommit(dispatch);
	expect(owner.activeElement).toBe(button);
});

test('a held focus onto a field the commit unhid lands', () => {
	const body = { name: 'body' };
	const owner: FakeDocument = { activeElement: body, body };
	const field = makeField('field', owner, true);

	const dispatch = marklessBeginFocusCommit(() => true);
	handOut(field).focus();
	field.hidden = false;
	marklessEndFocusCommit(dispatch);

	expect(owner.activeElement).toBe(field);
});
