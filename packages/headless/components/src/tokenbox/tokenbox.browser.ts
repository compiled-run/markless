import { render, renderSSR } from '@markless/vitest-browser';
import axe from 'axe-core';
import { page, userEvent } from 'vite-plus/test/browser';
import { expect, test } from 'vitest';
import Controlled from './scenarios/controlled.tsui';
import DisabledForm from './scenarios/disabled-form.tsui';
import Mention from './scenarios/mention.tsui';
import PageValue from './scenarios/page-value.tsui';
import Prefilled from './scenarios/prefilled.tsui';
import PromptForm from './scenarios/prompt-form.tsui';
import TwoTokenBoxes from './scenarios/two-tokenboxes.tsui';
import {
	flatten,
	fromParts,
	insertText,
	insertToken,
	parse,
	serialize,
	spans,
	splice,
	triggerAt,
} from './token-walk.ts';
import type { TokenBoxSegment } from './tokenbox-types.ts';

const Root = page.getByTestId('root');
const Label = page.getByTestId('label');
const Input = page.getByTestId('input');
const Held = page.getByTestId('held');
const Reports = page.getByTestId('reports');
const Description = page.getByTestId('description');
const ErrorMessage = page.getByTestId('error');
const Submitted = page.getByTestId('submitted');
const TriggerChar = page.getByTestId('trigger-char');
const TriggerQuery = page.getByTestId('trigger-query');

// The SSR harness rewrites a literal `renderSSR` call site, so the mount cannot be
// passed by reference or hidden in a helper: each test branches on the mode instead.
const MODES = ['CSR', 'SSR'] as const;

// The same tags the shared conformance battery runs. Contrast is absent on
// purpose rather than by suppression: this family ships unstyled.
const AXE_TAGS = ['wcag2a', 'wcag21a'] as const;

function el<T extends Element = HTMLElement>(locator: { element(): Element | null }) {
	const found = locator.element();
	if (!found) throw new Error('Expected the part to be on the page.');
	return found as T;
}

const at = (id: string) => el(page.getByTestId(id));

/** Tests may query freely; family source may not. */
function tokensIn(surface: Element = el(Input)): string[] {
	return [...surface.querySelectorAll('[ui-token]')].map(
		(one) => one.getAttribute('ui-value') ?? '',
	);
}

function labelsIn(surface: Element = el(Input)): string[] {
	return [...surface.querySelectorAll('[ui-token]')].map((one) => one.textContent ?? '');
}

function tokenElement(value: string, surface: Element = el(Input)): HTMLElement {
	const found = surface.querySelector(`[ui-token][ui-value="${value}"]`);
	if (!found) throw new Error(`No token carrying ${value} is on the page.`);
	return found as HTMLElement;
}

/** The caret, as the one offset the family measures it in. */
function caretIn(surface: Element = el(Input)): number {
	const selection = window.getSelection();
	const node = selection?.focusNode;
	if (!selection || !node) return -1;
	const upTo = document.createRange();
	upTo.selectNodeContents(surface);
	upTo.setEnd(node, selection.focusOffset);
	return upTo.toString().length;
}

function caretToEnd(surface: Element = el(Input)) {
	(surface as HTMLElement).focus();
	const range = document.createRange();
	range.selectNodeContents(surface);
	range.collapse(false);
	const selection = window.getSelection();
	selection?.removeAllRanges();
	selection?.addRange(range);
}

function caretAfterToken(value: string, surface: Element = el(Input)) {
	(surface as HTMLElement).focus();
	const range = document.createRange();
	range.setStartAfter(tokenElement(value, surface));
	range.collapse(true);
	const selection = window.getSelection();
	selection?.removeAllRanges();
	selection?.addRange(range);
}

// A handler runs a dispatch behind the gesture that raised it, so a value that
// leaked can still be in the queue when the next line reads the field. "Nothing
// was reported" is proved by letting the queue drain, the same way the hold rows
// in this lane prove a stopped clock. Measured: a leak lands well inside 600ms.
const drained = () => new Promise((resolve) => setTimeout(resolve, 1000));

/** What the family's own read of the surface normalises away. */
const plainSpaces = (text: string | null) => (text ?? '').replaceAll('\u00a0', ' ');

/**
 * The region an IME owns between its two boundaries, as a function that rewrites
 * the pre-edit in place and raises the events a real composition raises around
 * it. Call it once the caret is where the composition starts.
 */
function composition(surface: Element = el(Input)) {
	const selection = window.getSelection();
	const range = selection?.getRangeAt(0);
	const node = range?.startContainer;
	if (!range || !node || node.nodeType !== Node.TEXT_NODE)
		throw new Error('An IME composes inside the text run the caret is in.');
	const run = node as Text;
	const before = run.data.slice(0, range.startOffset);
	const after = run.data.slice(range.startOffset);
	// The text is in the surface before the events that announce it, which is the
	// order that makes a pre-edit visible without being part of the value.
	const write = (text: string) => {
		run.data = before + text + after;
		const caret = document.createRange();
		caret.setStart(run, before.length + text.length);
		caret.collapse(true);
		selection?.removeAllRanges();
		selection?.addRange(caret);
	};
	return {
		preEdit(text: string) {
			write(text);
			surface.dispatchEvent(
				new CompositionEvent('compositionupdate', { bubbles: true, data: text }),
			);
			surface.dispatchEvent(
				new InputEvent('input', {
					bubbles: true,
					inputType: 'insertCompositionText',
					data: text,
					isComposing: true,
				}),
			);
		},
		/** The candidate that was chosen, which is not what the pre-edit showed. */
		commit(text: string) {
			write(text);
			surface.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: text }));
		},
	};
}

/**
 * Everything the box reports from here on, read off the scenario's append-only
 * log. Sampling the value field cannot answer "was anything reported": the DOM
 * commit coalesces, so a value taken mid-composition and the one taken at the
 * end reach the field as a single write.
 */
function reportsFrom() {
	const before = (el(Reports).textContent ?? '').length;
	return () => (el(Reports).textContent ?? '').slice(before);
}

async function expectNoAxeViolations(container: Element, phase: string) {
	const results = await axe.run(container as HTMLElement, {
		runOnly: { type: 'tag', values: [...AXE_TAGS] },
		resultTypes: ['violations'],
	});
	const reported = results.violations.map((violation) => {
		const nodes = violation.nodes.map((node) => `      ${node.html}`).join('\n');
		return `  ${violation.id} (${violation.impact ?? 'unknown impact'}): ${violation.help}\n${nodes}`;
	});
	expect(reported, `axe violations while ${phase}`).toEqual([]);
}

function scopeOf(result: { container: unknown }): Element {
	const container = result.container;
	if (!(container instanceof Element)) throw new Error('The mount handed back no DOM container.');
	return container;
}

const TEXT = (text: string): TokenBoxSegment => ({ kind: 'text', text });
const TOKEN = (value: string, label: string): TokenBoxSegment => ({ kind: 'token', value, label });

// ---------------------------------------------------------------------------
// The value arithmetic, held on its own. There is no node lane in this package,
// so the flatten, the splice, the trigger scan and the serialization are rows
// here — the same functions the surface's handlers call.
// ---------------------------------------------------------------------------

test('a value flattens to the character space a caret is measured in', () => {
	const value = [TEXT('hi '), TOKEN('u_1', 'Alice'), TEXT(' there')];
	expect(flatten(value)).toBe('hi Alice there');
	// A token occupies exactly what its label renders: that is the whole contract
	// between the model and a DOM Range.
	expect(spans(value).map((span) => [span.start, span.end])).toEqual([
		[0, 3],
		[3, 8],
		[8, 14],
	]);
});

test('a splice that touches any part of a token takes the whole token', () => {
	const value = [TEXT('hi '), TOKEN('u_1', 'Alice'), TEXT(' there')];
	// One character into the token is enough: half a token is not a value.
	expect(splice(value, 2, 5, []).segments.map(flattenOne)).toEqual(['hi', ' there']);
	expect(splice(value, 0, 3, []).segments.map(flattenOne)).toEqual(['Alice', ' there']);
	// A range entirely inside one text run leaves the token alone.
	expect(splice(value, 0, 2, []).segments.map(flattenOne)).toEqual([' ', 'Alice', ' there']);
});

function flattenOne(segment: TokenBoxSegment): string {
	return segment.kind === 'text' ? segment.text : segment.label;
}

test('a token arrives with the space that keeps the caret out of the dead spot', () => {
	const value = [TEXT('hi @al')];
	const edit = insertToken(value, 3, 6, 'u_1', 'Alice');
	expect(edit.segments.map(flattenOne)).toEqual(['hi ', 'Alice', ' ']);
	// `at` names the run the caret belongs at the end of - the space, not the token.
	expect(edit.at).toBe(2);
	expect(edit.segments[edit.at]?.kind).toBe('text');
});

test('inserted text replaces the range it was given', () => {
	const value = [TEXT('hi '), TOKEN('u_1', 'Alice')];
	const edit = insertText(value, 3, 8, 'Bo');
	expect(edit.segments.map(flattenOne)).toEqual(['hi ', 'Bo']);
	expect(edit.at).toBe(1);
	expect(insertText(value, 3, 3, '').at).toBe(-1);
});

test('a trigger is one character, at a boundary, with nothing but the query after it', () => {
	const value = [TEXT('hi @al')];
	expect(triggerAt(value, 6, ['@'])).toEqual({ char: '@', query: 'al', start: 3, end: 6 });
	// The caret before the query still sits in the same context.
	expect(triggerAt(value, 4, ['@'])?.query).toBe('');
	// Whitespace ends it: the person has moved on.
	expect(triggerAt([TEXT('hi @al ce')], 9, ['@'])).toBeUndefined();
	// Mid-word is not a boundary, so an email address opens nothing.
	expect(triggerAt([TEXT('a@b')], 3, ['@'])).toBeUndefined();
	// No triggers configured is the default, and it is silent.
	expect(triggerAt(value, 6, [])).toBeUndefined();
	// A run starts fresh after a token.
	expect(triggerAt([TOKEN('u_1', 'Alice'), TEXT('@b')], 7, ['@'])?.query).toBe('b');
	expect(triggerAt([TEXT('hi /re')], 6, ['@', '/'])?.char).toBe('/');
});

test('a value rebuilds from a flat string and the offsets its tokens occupy', () => {
	const rebuilt = fromParts('hi Alice there', [
		{ start: 3, end: 8, value: 'u_1', label: 'Alice' },
	]);
	expect(rebuilt.map(flattenOne)).toEqual(['hi ', 'Alice', ' there']);
	expect(flatten(rebuilt)).toBe('hi Alice there');
	// A token at either end leaves no empty run behind.
	expect(fromParts('Alice', [{ start: 0, end: 5, value: 'u_1', label: 'Alice' }])).toHaveLength(1);
});

test('the form format round-trips, and a mangled one gives an empty box', () => {
	const value = [TEXT('hi '), TOKEN('u_1', 'Alice, "the" one')];
	expect(parse(serialize(value)).map(flattenOne)).toEqual(['hi ', 'Alice, "the" one']);
	expect(serialize(value)).toBe(
		'[{"kind":"text","text":"hi "},{"kind":"token","value":"u_1","label":"Alice, \\"the\\" one"}]',
	);
	expect(parse('not json')).toEqual([]);
	expect(parse('[{"kind":"mystery"}]')).toEqual([]);
});

// ---------------------------------------------------------------------------
// The family in a page.
// ---------------------------------------------------------------------------

for (const mode of MODES) {
	test(`${mode}: the surface is a contenteditable textbox its label names`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		expect(el(Input).getAttribute('role')).toBe('textbox');
		expect(el(Input).getAttribute('contenteditable')).toBe('true');
		// Single line by default: a prompt field is one line until its author says so.
		expect(el(Input).getAttribute('aria-multiline')).toBe('false');

		const labelId = el(Label).getAttribute('id');
		expect(labelId).toBeTruthy();
		expect(el(Input).getAttribute('aria-labelledby')).toBe(labelId);
		expect(el(Input).getAttribute('aria-describedby')).toContain(
			el(Description).getAttribute('id') ?? '',
		);
		expect(el(Root).hasAttribute('ui-empty')).toBe(true);
	});

	test(`${mode}: a prefilled value renders as text interrupted by atomic tokens`, async () => {
		if (mode === 'CSR') await render(Prefilled);
		else await renderSSR(Prefilled);

		expect(el(Input).textContent).toBe('Ask Alice Chen about Q3 plan today');
		expect(tokensIn()).toEqual(['u_1', 'doc_9']);
		expect(labelsIn()).toEqual(['Alice Chen', 'Q3 plan']);
		// The island is what makes a token atomic to the browser's own editing
		// engine, rather than to key handling this family would have to write.
		for (const token of el(Input).querySelectorAll('[ui-token]')) {
			expect(token.getAttribute('contenteditable')).toBe('false');
		}
	});

	test(`${mode}: typing is reported without the surface being re-rendered`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		await userEvent.keyboard('hello');
		await expect.poll(() => el(Held).textContent).toBe('hello');
		await expect.poll(() => el(Input).textContent).toBe('hello');
	});

	test(`${mode}: a trigger context opens behind the caret and carries what was typed`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		await userEvent.keyboard('hi @al');
		await expect.poll(() => el(TriggerChar).textContent).toBe('@');
		await expect.poll(() => el(TriggerQuery).textContent).toBe('al');

		// A space ends it, which is what closes a mention popover.
		await userEvent.keyboard(' ');
		await expect.poll(() => el(TriggerChar).textContent).toBe('');
	});

	test(`${mode}: inserting a token replaces the trigger text it was searching`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		await userEvent.keyboard('hi @al');
		await expect.poll(() => el(TriggerQuery).textContent).toBe('al');

		at('suggest-u_1').click();
		await expect.poll(() => tokensIn()).toEqual(['u_1']);
		await expect.poll(() => el(Held).textContent).toBe('hi [u_1] ');
		// The trigger is spent, so a popover reading it closes.
		await expect.poll(() => el(TriggerChar).textContent).toBe('');
	});

	test(`${mode}: a token inserted with no trigger lands at the caret`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		await userEvent.keyboard('hi ');
		at('suggest-u_2').click();
		await expect.poll(() => el(Held).textContent).toBe('hi [u_2] ');
	});

	test(`${mode}: typing beside a token leaves it a token`, async () => {
		if (mode === 'CSR') await render(Prefilled);
		else await renderSSR(Prefilled);

		caretToEnd();
		await userEvent.keyboard('!');
		await expect.poll(() => el(Held).textContent).toBe('Ask [u_1] about [doc_9] today!');
	});

	// The claim is "as one unit", not "in one press": Chromium selects the island
	// first and removes it on the next press, Gecko removes it outright. What no
	// engine does is leave a fragment of the label behind, and that is what a
	// person means by a token deleting as a whole.
	test(`${mode}: backspace against a token takes the whole token`, async () => {
		if (mode === 'CSR') await render(Prefilled);
		else await renderSSR(Prefilled);

		caretAfterToken('u_1');
		await userEvent.keyboard('{Backspace}{Backspace}');
		await expect.poll(() => tokensIn()).toEqual(['doc_9']);
		await expect.poll(() => el(Input).textContent?.includes('Alice')).toBe(false);
		await expect.poll(() => el(Input).textContent?.includes('Chen')).toBe(false);
	});

	// Pins the substrate rather than any code in this family: a
	// contenteditable="false" island has no interior caret positions, so one
	// ArrowLeft crosses the whole label rather than stepping into it.
	test(`${mode}: the caret steps over a token instead of into it`, async () => {
		if (mode === 'CSR') await render(Prefilled);
		else await renderSSR(Prefilled);

		caretAfterToken('u_1');
		const after = caretIn();
		expect(after).toBe('Ask Alice Chen'.length);

		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(() => caretIn()).toBe('Ask '.length);
	});

	test(`${mode}: a paste arrives as plain text and nothing else`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		const transfer = new DataTransfer();
		transfer.setData('text/plain', 'plain words');
		transfer.setData('text/html', '<b onclick="boom()">rich</b>');
		el(Input).dispatchEvent(
			new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }),
		);

		await expect.poll(() => el(Held).textContent).toBe('plain words');
		await expect.poll(() => el(Input).querySelector('b')).toBe(null);
	});

	test(`${mode}: a single-line box folds a pasted newline rather than breaking`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		const transfer = new DataTransfer();
		transfer.setData('text/plain', 'one\ntwo');
		el(Input).dispatchEvent(
			new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }),
		);
		await expect.poll(() => el(Held).textContent).toBe('one two');
	});

	// The paste row above covers a newline arriving in text. This is the other way
	// a break reaches a single-line box: the key itself, refused at beforeinput.
	test(`${mode}: a single-line box refuses the Enter key as well as a pasted newline`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		await userEvent.keyboard('one');
		await expect.poll(() => el(Held).textContent).toBe('one');

		// The words after the refused key are what wait it out: they land on the
		// same line, so the break never reached the surface.
		await userEvent.keyboard('{Enter}two');
		await expect.poll(() => el(Held).textContent).toBe('onetwo');
		expect(plainSpaces(el(Input).textContent)).toBe('onetwo');
	});

	// The one rule the whole IME story reduces to: never mutate mid-composition.
	// Nothing is derived, nothing is reported and nothing re-renders until the
	// browser hands the region back.
	//
	// The pre-edit is dispatched rather than typed. A driver keystroke is a
	// committed insertion on every platform - `isComposing` false, no
	// compositionupdate - so typing between the two boundaries synthesises no
	// composition at all, and whether the guard is reached in time then depends
	// on how fast the runner drains its dispatch queue.
	test(`${mode}: nothing is derived or reported while a composition is in flight`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		await userEvent.keyboard('hi ');
		await expect.poll(() => el(Held).textContent).toBe('hi ');
		// The typing is let go of first: `settle` takes the surface as it is when
		// the handler runs, so a keystroke draining after the pre-edit is on screen
		// would report the pre-edit for a reason that is not about the guard.
		await drained();

		const since = reportsFrom();
		el(Input).dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
		const compose = composition();
		// Three updates, the way a pre-edit actually grows under an IME.
		for (const preEdit of ['n', 'ni', 'nihao']) {
			compose.preEdit(preEdit);
			// The DOM has the pre-edit string; the value deliberately does not. A
			// trailing space in a contenteditable is held as a non-breaking one,
			// which the family's own read normalises and a raw textContent does not.
			await expect.poll(() => plainSpaces(el(Input).textContent)).toBe(`hi ${preEdit}`);
			expect(el(Held).textContent).toBe('hi ');
		}

		// The pre-edit stays on screen until every dispatch it raised has run, so a
		// late derivation still reads it and still shows up in the log below.
		await drained();

		// The candidate is not the pre-edit, which is what makes a mid-flight
		// derivation nameable: 'hi nihao' is a value this box must never have had.
		compose.commit('你好');
		await expect.poll(() => el(Held).textContent).toBe('hi 你好');
		// One report, the committed one. Every pre-edit passed unreported.
		expect(since()).toBe('hi 你好;');
	});

	// The same rule with the boundary taken away, which is the ordering a real IME
	// can hand a handler that runs a dispatch behind the gesture: the pre-edit is
	// already arriving while the compositionstart handler is still queued. An
	// input event that says it is composing is not derived from either way.
	test(`${mode}: an input that says it is composing is not derived from`, async () => {
		if (mode === 'CSR') await render(Mention);
		else await renderSSR(Mention);

		caretToEnd();
		await userEvent.keyboard('hi ');
		await expect.poll(() => el(Held).textContent).toBe('hi ');
		// The typing is let go of first: `settle` takes the surface as it is when
		// the handler runs, so a keystroke draining after the pre-edit is on screen
		// would report the pre-edit for a reason that is not about the guard.
		await drained();

		const since = reportsFrom();
		const compose = composition();
		compose.preEdit('nihao');
		await expect.poll(() => plainSpaces(el(Input).textContent)).toBe('hi nihao');
		await drained();

		compose.commit('你好');
		await expect.poll(() => el(Held).textContent).toBe('hi 你好');
		expect(since()).toBe('hi 你好;');
	});

	test(`${mode}: a controlled box passes its own emit back over without re-rendering`, async () => {
		if (mode === 'CSR') await render(Controlled);
		else await renderSSR(Controlled);

		caretToEnd();
		await userEvent.keyboard('abc');
		await expect.poll(() => el(Held).textContent).toBe('abc');
		// The caret survived the round trip: an echo is not an external change.
		expect(caretIn()).toBe(3);

		// A genuinely different array does re-render, which is what controlling it buys.
		at('reset').click();
		await expect.poll(() => tokensIn()).toEqual(['u_9']);
		await expect.poll(() => el(Input).textContent).toBe('from Reset');
	});

	test(`${mode}: a value the page sets replaces whatever was typed`, async () => {
		if (mode === 'CSR') await render(PageValue);
		else await renderSSR(PageValue);
		const surface = el(Input);
		const shows = async (text: string) => {
			await expect.poll(() => plainSpaces(surface.textContent)).toBe(text);
			await expect
				.poll(() => plainSpaces(el(Held).textContent).trim())
				.toBe(text.replace('Alice', '[u_1]'));
			expect(surface.contains(at('hint'))).toBe(true);
		};
		const typeAtEnd = async (text: string) => {
			surface.focus();
			const range = document.createRange();
			range.setStartBefore(at('hint').parentElement as HTMLElement);
			range.collapse(true);
			window.getSelection()?.removeAllRanges();
			window.getSelection()?.addRange(range);
			await userEvent.keyboard(text);
		};

		await shows('ask Alice now');
		await typeAtEnd('j');
		await shows('ask Alice nowj');
		// Back to the very value the box started with.
		at('start').click();
		await shows('ask Alice now');
		expect(tokensIn()).toEqual(['u_1']);

		at('clear').click();
		await shows('');
		for (const [button, after] of [['clear', ''], ['load', 'loaded']] as const) {
			await typeAtEnd('abc');
			await shows('abc');
			at(button).click();
			await shows(after);
		}
		// The caret the page's change left behind is at the end of its text.
		surface.focus();
		await userEvent.keyboard('!');
		await shows('loaded!');
	});

	test(`${mode}: a deleted token stays deleted when its value comes back from the page`, async () => {
		if (mode === 'CSR') await render(PageValue);
		else await renderSSR(PageValue);

		caretAfterToken('u_1');
		await userEvent.keyboard('{Backspace}{Backspace}');
		await expect.poll(() => tokensIn()).toEqual([]);
		await expect.poll(() => el(Held).textContent).not.toContain('u_1');
		await drained();
		expect(tokensIn()).toEqual([]);
	});

	test(`${mode}: the form field carries the whole value as JSON`, async () => {
		if (mode === 'CSR') await render(PromptForm);
		else await renderSSR(PromptForm);

		at('submit').click();
		await expect.poll(() => el(Submitted).textContent).toBe(
			'[{"kind":"text","text":"hi "},{"kind":"token","value":"u_1","label":"Alice Chen"}]',
		);
	});

	// A disabled control is barred from submission by the platform, so the flag has
	// to reach the hidden input and not just the editing surface.
	test(`${mode}: a disabled box submits nothing`, async () => {
		if (mode === 'CSR') await render(DisabledForm);
		else await renderSSR(DisabledForm);

		const hidden = el(page.getByTestId('field')).querySelector('input');
		expect(hidden).not.toBe(null);
		expect((hidden as HTMLInputElement).disabled).toBe(true);
		at('submit').click();
		await expect.poll(() => el(Submitted).textContent).toBe('absent');
	});

	// The splice is guarded in the shared method rather than in the handler, so a
	// paste onto a surface the browser is not letting anyone edit inserts nothing.
	test(`${mode}: a paste into a disabled box inserts nothing`, async () => {
		if (mode === 'CSR') await render(DisabledForm);
		else await renderSSR(DisabledForm);

		const before = el(Input).textContent;
		const transfer = new DataTransfer();
		transfer.setData('text/plain', 'intruder');
		el(Input).dispatchEvent(
			new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }),
		);

		await expect.poll(() => el(Input).textContent).toBe(before);
		expect(el(Input).textContent).not.toContain('intruder');
	});

	test(`${mode}: the error is named ahead of the hint, and carries an alert role`, async () => {
		if (mode === 'CSR') await render(PromptForm);
		else await renderSSR(PromptForm);

		const described = (el(Input).getAttribute('aria-describedby') ?? '').split(/\s+/);
		expect(described[0]).toBe(el(ErrorMessage).getAttribute('id'));
		expect(described[1]).toBe(el(Description).getAttribute('id'));
		expect(el(ErrorMessage).getAttribute('role')).toBe('alert');
		expect(el(Input).getAttribute('aria-invalid')).toBe('true');
		expect(el(Input).getAttribute('aria-required')).toBe('true');
	});

	test(`${mode}: two boxes on a page answer for their own widget`, async () => {
		if (mode === 'CSR') await render(TwoTokenBoxes);
		else await renderSSR(TwoTokenBoxes);

		expect(at('right-input').textContent).toBe('see Q3 plan');
		expect(at('left-input').textContent).toBe('');

		caretToEnd(at('left-input'));
		await userEvent.keyboard('mine');
		await expect.poll(() => at('left-held').textContent).toBe('mine');
		// The right box did not hear a keystroke aimed at the left one.
		await expect.poll(() => at('right-input').textContent).toBe('see Q3 plan');
		expect(at('right-held').textContent).toBe('');
	});

	test(`${mode}: the anatomy is clean under axe, empty and with tokens in it`, async () => {
		const mounted = mode === 'CSR' ? await render(PromptForm) : await renderSSR(PromptForm);
		const scope = scopeOf(mounted);

		await expectNoAxeViolations(scope, 'at rest with a token in the box');

		caretToEnd();
		await userEvent.keyboard(' more');
		// the browser stores a line-final space as U+00A0; compare normalized
		await expect.poll(() => el(Input).textContent?.replace(/\u00a0/g, ' ')).toBe('hi Alice Chen more');
		await expectNoAxeViolations(scope, 'after typing');
	});
}

// The browser deletes a token as the default action of the keydown that starts resume, before the
// runtime resolves its locators; the resumed box still owns the surface that remains.
test('SSR: a token deleted by the keydown that starts resume leaves the box resumable', async () => {
	const errors: unknown[] = [];
	const onRejection = (event: PromiseRejectionEvent) => errors.push(event.reason);
	window.addEventListener('unhandledrejection', onRejection);
	try {
		await renderSSR(Prefilled);
		caretAfterToken('u_1');
		el(Input).dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
		);
		tokenElement('u_1').remove();

		caretToEnd();
		await userEvent.keyboard('!');
		await expect.poll(() => el(Held).textContent).toContain('!');
		expect(tokensIn()).toEqual(['doc_9']);
		expect(errors).toEqual([]);
	} finally {
		window.removeEventListener('unhandledrejection', onRejection);
	}
});
