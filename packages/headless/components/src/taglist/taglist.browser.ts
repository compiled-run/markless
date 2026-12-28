import { render, renderSSR } from '@markless/vitest-browser';
import axe from 'axe-core';
import { page, userEvent } from 'vite-plus/test/browser';
import { expect, test } from 'vitest';
import Basic from './scenarios/basic.tsui';
import Capped from './scenarios/capped.tsui';
import ConsumerState from './scenarios/consumer-state.tsui';
import Disabled from './scenarios/disabled.tsui';
import DisabledForm from './scenarios/disabled-form.tsui';
import DisplayOnly from './scenarios/display-only.tsui';
import Editable from './scenarios/editable.tsui';
import TopicsForm from './scenarios/topics-form.tsui';
import TwoTagLists from './scenarios/two-taglists.tsui';
import TypedAhead from './scenarios/typed-ahead.tsui';
import { admit, afterRemoval, nextHighlight, rename, splitPasted } from './tag-walk.ts';

const Root = page.getByTestId('root');
const Label = page.getByTestId('label');
const Input = page.getByTestId('input');
const Row = page.getByTestId('row');
const Field = page.getByTestId('field');
const Held = page.getByTestId('held');
const Description = page.getByTestId('description');
const ErrorMessage = page.getByTestId('error');
const Submitted = page.getByTestId('submitted');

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
const closeFor = (tag: string) => el<HTMLButtonElement>(page.getByTestId(`itemclose-${tag}`));
const editFor = (tag: string) => el<HTMLInputElement>(page.getByTestId(`iteminput-${tag}`));

/** The tags on the page, in the order they are rendered. */
function shownTags(row: Element = el(Row)): string[] {
	return [...row.children].map((one) => one.getAttribute('ui-value') ?? '');
}

/** What the root's always-mounted live region is saying. */
function spoken(scope: Element = el(Root)): string {
	const region = scope.querySelector('output[aria-live]');
	if (!region) throw new Error('The root rendered no live region.');
	return region.textContent ?? '';
}

async function typeInto(locator: { element(): Element | null }, keys: string) {
	el<HTMLInputElement>(locator).focus();
	await userEvent.keyboard(keys);
}

/** Text that arrives as one input, the way dictation or autofill inserts it. */
function insertRun(field: HTMLInputElement, text: string) {
	field.focus();
	field.value += text;
	field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
}

/** Put the caret exactly where a row needs it, then press. */
async function pressAtCaret(field: HTMLInputElement, caret: number, keys: string) {
	field.focus();
	field.setSelectionRange(caret, caret);
	await userEvent.keyboard(keys);
}

// A handler runs a dispatch behind the gesture that raised it, so a commit that
// leaked can still be in the queue when the next line reads the row.
const drained = () => new Promise((resolve) => setTimeout(resolve, 1000));

/**
 * The region an IME owns inside a plain field, as the events a real composition
 * raises around a pre-edit that is already in the field's own text.
 */
function composition(field: HTMLInputElement) {
	field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
	const write = (text: string) => {
		field.value = text;
		field.setSelectionRange(text.length, text.length);
	};
	return {
		preEdit(text: string) {
			write(text);
			field.dispatchEvent(
				new CompositionEvent('compositionupdate', { bubbles: true, data: text }),
			);
			field.dispatchEvent(
				new InputEvent('input', {
					bubbles: true,
					inputType: 'insertCompositionText',
					data: text,
					isComposing: true,
				}),
			);
		},
		/** The key an IME accepts a candidate with: still inside the composition. */
		press(key: string) {
			field.dispatchEvent(
				new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, isComposing: true }),
			);
		},
		/** The candidate that was chosen, which is not what the pre-edit showed. */
		commit(text: string) {
			this.preEdit(text);
			field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: text }));
		},
	};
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

// ---------------------------------------------------------------------------
// The value arithmetic, held on its own. There is no node lane in this package,
// so the walk, the split, the admission and the rename are rows here — the same
// four functions a future multi-select combobox would reuse.
// ---------------------------------------------------------------------------

test('the walk steps through the tags and hands the caret back off the right end', () => {
	const tags = ['a', 'b', 'c'];
	// Nothing highlighted: left lands on the LAST tag, which is what makes
	// ArrowLeft from the field walk into the row from the end nearest the caret.
	expect(nextHighlight(tags, '', 'ArrowLeft')).toBe('c');
	expect(nextHighlight(tags, 'c', 'ArrowLeft')).toBe('b');
	expect(nextHighlight(tags, 'a', 'ArrowLeft')).toBeUndefined();
	expect(nextHighlight(tags, 'a', 'ArrowRight')).toBe('b');
	// Off the last tag is the empty string: the caret, not a wrap.
	expect(nextHighlight(tags, 'c', 'ArrowRight')).toBe('');
	expect(nextHighlight(tags, '', 'ArrowRight')).toBeUndefined();
	expect(nextHighlight(tags, 'b', 'Home')).toBe('a');
	expect(nextHighlight(tags, 'b', 'End')).toBe('c');
	expect(nextHighlight([], '', 'ArrowLeft')).toBeUndefined();
});

test('the highlight lands on a neighbour after a removal, and on the caret when the row empties', () => {
	expect(afterRemoval(['a', 'b', 'c'], 'b')).toBe('c');
	expect(afterRemoval(['a', 'b', 'c'], 'c')).toBe('b');
	expect(afterRemoval(['a'], 'a')).toBe('');
	expect(afterRemoval(['a', 'b'], 'z')).toBe('');
});

test('a pasted string splits on the delimiter, trims, and drops the empties', () => {
	expect(splitPasted('a, b ,,c', ',')).toEqual(['a', 'b', 'c']);
	expect(splitPasted('a;b', ';')).toEqual(['a', 'b']);
	expect(splitPasted('  ', ',')).toEqual([]);
	expect(splitPasted('a,b', '')).toEqual(['a,b']);
});

test('admission dedupes, trims, and stops at the cap', () => {
	expect(admit(['a'], ['b', 'a', 'c'], 0)).toEqual(['a', 'b', 'c']);
	expect(admit(['a'], [' b '], 0)).toEqual(['a', 'b']);
	expect(admit(['a'], ['b', 'c', 'd'], 3)).toEqual(['a', 'b', 'c']);
	expect(admit([], ['', '  '], 0)).toEqual([]);
});

test('an admission that changes nothing gives back the array it was handed', () => {
	const held = ['a', 'b'];
	expect(admit(held, ['a'], 0)).toBe(held);
	expect(admit(held, [], 0)).toBe(held);
	expect(admit(held, ['c'], 2)).toBe(held);
});

test('a rename keeps the tag in place, and merges rather than duplicating', () => {
	expect(rename(['a', 'b', 'c'], 'b', 'z')).toEqual(['a', 'z', 'c']);
	expect(rename(['a', 'b'], 'b', '')).toEqual(['a']);
	// Editing one tag onto another merges the two: two tags reading the same words
	// would be indistinguishable to the highlight, which is keyed by value.
	expect(rename(['a', 'b'], 'b', 'a')).toEqual(['a']);
	expect(rename(['a', 'b'], 'b', 'b')).toEqual(['a', 'b']);
	expect(rename(['a'], 'z', 'y')).toEqual(['a']);
});

// ---------------------------------------------------------------------------
// The family in a page.
// ---------------------------------------------------------------------------

for (const mode of MODES) {
	test(`${mode}: the family renders its whole anatomy`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		expect(el(Root).getAttribute('role')).toBe('group');
		expect(el(Label).tagName).toBe('LABEL');
		expect(el<HTMLInputElement>(Input).type).toBe('text');
		expect(shownTags()).toEqual(['alpha', 'beta']);
		expect(at('itemlabel-alpha').textContent).toBe('alpha');
		expect(closeFor('alpha').tagName).toBe('BUTTON');
	});

	test(`${mode}: the label names the root and points at the field`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		const labelId = el(Label).getAttribute('id');
		expect(labelId).toBeTruthy();
		expect(el(Root).getAttribute('aria-labelledby')).toBe(labelId);
		expect(el(Label).getAttribute('for')).toBe(el(Input).getAttribute('id'));
	});

	test(`${mode}: every delete button is named with the tag it removes`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		expect(closeFor('alpha').getAttribute('aria-label')).toBe('Remove alpha');
		expect(closeFor('beta').getAttribute('aria-label')).toBe('Remove beta');
	});

	test(`${mode}: pressing a delete button takes that tag off the list`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		closeFor('alpha').click();
		await expect.poll(() => el(Held).textContent).toBe('beta');
		await expect.poll(() => shownTags()).toEqual(['beta']);
	});

	test(`${mode}: a removal is spoken by the live region the root always renders`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		closeFor('beta').click();
		await expect.poll(() => spoken()).toBe('beta removed');
	});

	test(`${mode}: typing the delimiter commits the words before it`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await typeInto(Input, 'gamma,');
		await expect.poll(() => el(Held).textContent).toBe('alpha|beta|gamma');
		await expect.poll(() => el<HTMLInputElement>(Input).value).toBe('');
		await expect.poll(() => spoken()).toBe('gamma added');
	});

	test(`${mode}: keys typed while a commit is running are not committed twice`, async () => {
		if (mode === 'CSR') await render(TypedAhead);
		else await renderSSR(TypedAhead);

		const field = el<HTMLInputElement>(Input);
		insertRun(field, 'two;three;');
		await expect.poll(() => el(Held).textContent).toBe('one|two|three');
		// The scenario landed a key while that commit ran; this is that key's own input.
		field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'r' }));
		await expect.poll(() => field.value).toBe('four');
		// Re-reading the committed words would hit the cap and announce a refusal nobody asked for.
		await expect.poll(() => spoken()).toBe('2 tags added');
		await expect.poll(() => el(Held).textContent).toBe('one|two|three');
	});

	test(`${mode}: enter commits the typed words`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await typeInto(Input, 'gamma{Enter}');
		await expect.poll(() => el(Held).textContent).toBe('alpha|beta|gamma');
		await expect.poll(() => el<HTMLInputElement>(Input).value).toBe('');
	});

	test(`${mode}: a tag already held is passed over rather than repeated`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await typeInto(Input, 'alpha{Enter}');
		await expect.poll(() => el(Held).textContent).toBe('alpha|beta');
		await expect.poll(() => shownTags()).toEqual(['alpha', 'beta']);
	});

	test(`${mode}: arrow left at caret 0 walks into the row from the end`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(true);
		// The caret never left the field: that is the whole split focus model.
		expect(document.activeElement).toBe(el(Input));

		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(() => at('item-alpha').hasAttribute('ui-highlighted')).toBe(true);
		// The left end holds rather than wrapping.
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(() => at('item-alpha').hasAttribute('ui-highlighted')).toBe(true);
	});

	test(`${mode}: arrow right walks back out of the row and gives the caret its keys back`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{ArrowRight}');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(false);
		await expect.poll(() => at('item-alpha').hasAttribute('ui-highlighted')).toBe(false);
	});

	test(`${mode}: arrow left with text under the caret moves the caret, not the walk`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await typeInto(Input, 'word');
		await userEvent.keyboard('{ArrowLeft}');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(false);
		await expect.poll(() => el<HTMLInputElement>(Input).selectionStart).toBe(3);
	});

	test(`${mode}: backspace walks before it deletes`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await typeInto(Input, '{Backspace}');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(true);
		await expect.poll(() => el(Held).textContent).toBe('alpha|beta');

		await userEvent.keyboard('{Backspace}');
		await expect.poll(() => el(Held).textContent).toBe('alpha');
	});

	test(`${mode}: backspace with text in the field deletes text and leaves the row alone`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await typeInto(Input, 'ab{Backspace}');
		await expect.poll(() => el<HTMLInputElement>(Input).value).toBe('a');
		await expect.poll(() => shownTags()).toEqual(['alpha', 'beta']);
	});

	test(`${mode}: delete removes the highlighted tag and the highlight lands on its neighbour`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{ArrowLeft}{Delete}');
		await expect.poll(() => el(Held).textContent).toBe('beta');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(true);
	});

	test(`${mode}: escape gives the walk back to the caret`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Escape}');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(false);
	});

	test(`${mode}: a paste splits into one tag per piece`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		const field = el<HTMLInputElement>(Input);
		field.focus();
		const data = new DataTransfer();
		data.setData('text', 'gamma, delta ,alpha');
		field.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
		// The already-held tag is passed over, the whitespace is trimmed.
		await expect.poll(() => el(Held).textContent).toBe('alpha|beta|gamma|delta');
	});

	// The row's `name={taglist.name}` reads a cell outside the repeated tag, and
	// the row template carries that read, so a tag the first render did not carry
	// is built with the name the served rows have.
	test(`${mode}: the form field hands back one entry per tag under one name`, async () => {
		if (mode === 'CSR') await render(TopicsForm);
		else await renderSSR(TopicsForm);

		await typeInto(Input, 'sport,');
		// The hidden inputs are what a form receives, so they are what this row
		// reads: the chips beside them are the consumer's own markup.
		await expect
			.poll(() => [...el(Field).querySelectorAll('input')].map((one) => one.value))
			.toEqual(['news', 'sport']);
		el(page.getByTestId('form')).dispatchEvent(
			new Event('submit', { bubbles: true, cancelable: true }),
		);
		await expect.poll(() => el(Submitted).textContent).toBe('news|sport');
	});

	test(`${mode}: the form field drops a tag the row started with, and takes it back`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		closeFor('alpha').click();
		await expect
			.poll(() => [...el(Field).querySelectorAll('input')].map((one) => one.value))
			.toEqual(['beta']);
		// The press hands focus to the next tag's button, and typing before that lands there.
		await expect.poll(() => document.activeElement).toBe(closeFor('beta'));
		await typeInto(Input, 'alpha,');
		await expect
			.poll(() => [...el(Field).querySelectorAll('input')].map((one) => one.value))
			.toEqual(['beta', 'alpha']);
	});

	// A disabled control is barred from submission by the platform, so the flag has
	// to reach the hidden inputs and not just the parts a person can touch.
	test(`${mode}: a disabled row submits none of its tags`, async () => {
		if (mode === 'CSR') await render(DisabledForm);
		else await renderSSR(DisabledForm);

		const hidden = [...el(Field).querySelectorAll('input')];
		expect(hidden.map((one) => one.value)).toEqual(['news', 'sport']);
		expect(hidden.map((one) => one.disabled)).toEqual([true, true]);
		el(page.getByTestId('form')).dispatchEvent(
			new Event('submit', { bubbles: true, cancelable: true }),
		);
		await expect.poll(() => el(page.getByTestId('submitted')).textContent).toBe('');
	});

	test(`${mode}: a consumer component inside the root reads the family's seeded state`, async () => {
		if (mode === 'CSR') await render(ConsumerState);
		else await renderSSR(ConsumerState);

		const summary = at('summary');
		expect(summary.getAttribute('ui-name')).toBe('topics');
		expect(summary.getAttribute('ui-count')).toBe('2');
		expect(summary.textContent).toBe('alpha|beta');
	});

	// Pinned: the text CALLS a method on the array (`join`), and an expression
	// that calls a method in a template position is wired to nothing. The position
	// is not the ingredient - an attribute spelled the same way stays stale too.
	test(`${mode}: a consumer component's text over the family's value refreshes`, async () => {
		if (mode === 'CSR') await render(ConsumerState);
		else await renderSSR(ConsumerState);

		await typeInto(Input, 'gamma,');
		await expect.poll(() => at('summary').getAttribute('ui-count')).toBe('3');
		await expect.poll(() => at('summary').textContent).toBe('alpha|beta|gamma');
	});

	test(`${mode}: the field names the error before the hint, and reports itself invalid`, async () => {
		if (mode === 'CSR') await render(TopicsForm);
		else await renderSSR(TopicsForm);

		const described = el(Input).getAttribute('aria-describedby') ?? '';
		expect(described.split(/\s+/)).toEqual([
			el(ErrorMessage).getAttribute('id'),
			el(Description).getAttribute('id'),
		]);
		expect(el(ErrorMessage).getAttribute('role')).toBe('alert');
		expect(el(Input).getAttribute('aria-invalid')).toBe('true');
		expect(el(Input).getAttribute('aria-required')).toBe('true');
	});

	test(`${mode}: the cap refuses the tag past it and says so`, async () => {
		if (mode === 'CSR') await render(Capped);
		else await renderSSR(Capped);

		// One insertion, so the whole run reaches one handler: typed key by key it would
		// announce each tag as its own delimiter lands, however fast the keys arrive.
		insertRun(el<HTMLInputElement>(Input), 'two;three;four;');
		await expect.poll(() => el(Held).textContent).toBe('one|two|three');
		// The run stopped at the cap, so it still admitted two. Only a run that
		// admits nothing at all is a refusal worth speaking.
		await expect.poll(() => spoken()).toBe('2 tags added');
		await typeInto(Input, 'five;');
		// A resumed document takes the first of these two gestures through a demand
		// load, so the second phrase needs more room than the default poll.
		await expect.poll(() => spoken(), { timeout: 4000 }).toBe('3 tags is the limit');
		await expect.poll(() => el(Held).textContent).toBe('one|two|three');
	});

	test(`${mode}: a display-only row has no field and still removes a tag`, async () => {
		if (mode === 'CSR') await render(DisplayOnly);
		else await renderSSR(DisplayOnly);

		expect(document.querySelectorAll('[data-testid="input"]').length).toBe(0);
		closeFor('green').click();
		await expect.poll(() => el(Held).textContent).toBe('red|blue');
	});

	test(`${mode}: the delete buttons of a display-only row are tab stops`, async () => {
		if (mode === 'CSR') await render(DisplayOnly);
		else await renderSSR(DisplayOnly);

		// No tabindex is written at all: they are ordinary buttons, which is the
		// deliberate divergence from React Aria's roving tabindex.
		expect(closeFor('red').hasAttribute('tabindex')).toBe(false);
		closeFor('red').focus();
		expect(document.activeElement).toBe(closeFor('red'));
	});

	test(`${mode}: the arrows walk focus along a display-only row`, async () => {
		if (mode === 'CSR') await render(DisplayOnly);
		else await renderSSR(DisplayOnly);

		closeFor('red').focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(() => document.activeElement).toBe(closeFor('green'));
		await userEvent.keyboard('{End}');
		await expect.poll(() => document.activeElement).toBe(closeFor('blue'));
		await userEvent.keyboard('{Home}');
		await expect.poll(() => document.activeElement).toBe(closeFor('red'));
	});

	// Enter and Space are the delete button's own activation, and the landing is
	// the same one Delete makes: the neighbour, or the field once the row is empty.
	test(`${mode}: activating a focused delete button by key lands focus on the neighbour`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		closeFor('alpha').focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => el(Held).textContent).toBe('beta');
		await expect.poll(() => document.activeElement).toBe(closeFor('beta'));

		await userEvent.keyboard(' ');
		await expect.poll(() => el(Held).textContent).toBe('');
		await expect.poll(() => document.activeElement).toBe(el(Input));
	});

	// The walk keys are cancelled in the field only while a tag is highlighted,
	// decided before the handler loads: Backspace on text stays the field's own.
	test(`${mode}: the field's walk keys are cancelled only while a tag is highlighted`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		const prevented = (key: string) => {
			const keydown = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
			el(Input).dispatchEvent(keydown);
			return keydown.defaultPrevented;
		};
		expect(prevented('Backspace')).toBe(false);
		expect(prevented('ArrowRight')).toBe(false);
		expect(prevented('Enter')).toBe(true);

		await typeInto(Input, '{ArrowLeft}');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(true);
		if (mode === 'CSR') {
			expect(prevented('Backspace')).toBe(true);
			expect(prevented('Delete')).toBe(true);
		}
	});

	test(`${mode}: clicking a tag highlights it`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await userEvent.click(at('itemlabel-alpha'));
		await expect.poll(() => at('item-alpha').hasAttribute('ui-highlighted')).toBe(true);
		await userEvent.click(at('itemlabel-beta'));
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(true);
		expect(at('item-alpha').hasAttribute('ui-highlighted')).toBe(false);
		expect(el(Held).textContent).toBe('alpha|beta');
	});

	test(`${mode}: delete on a focused tag removes it and focus lands on the neighbour`, async () => {
		if (mode === 'CSR') await render(DisplayOnly);
		else await renderSSR(DisplayOnly);

		const blueBefore = closeFor('blue');
		closeFor('green').focus();
		await userEvent.keyboard('{Delete}');
		await expect.poll(() => el(Held).textContent).toBe('red|blue');
		await expect.poll(() => at('item-blue').hasAttribute('ui-highlighted')).toBe(true);
		// DOM focus, not just the highlight. The commit re-inserts the rows it
		// keeps, so the button this handler focused is out of the document for part
		// of it - the runtime re-lands the focus once the commit is done.
		expect(closeFor('blue')).toBe(blueBefore);
		expect(document.activeElement).toBe(closeFor('blue'));
	});

	test(`${mode}: focusing a tag moves the walk onto it`, async () => {
		if (mode === 'CSR') await render(DisplayOnly);
		else await renderSSR(DisplayOnly);

		closeFor('green').focus();
		await expect.poll(() => at('item-green').hasAttribute('ui-highlighted')).toBe(true);
	});

	test(`${mode}: nothing is editable without the prop that says so`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
		// Enter with no edit part and no `editable` commits the (empty) field
		// instead, which changes nothing.
		await expect.poll(() => el(Held).textContent).toBe('alpha|beta');
	});

	test(`${mode}: enter on a highlighted tag opens its own field with its words in it`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
		await expect.poll(() => editFor('review').hidden).toBe(false);
		await expect.poll(() => document.activeElement).toBe(editFor('review'));
		expect(editFor('review').value).toBe('review');
	});

	test(`${mode}: enter in an edit field takes the new words and keeps the tag's place`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
		await expect.poll(() => document.activeElement).toBe(editFor('review'));
		editFor('review').setSelectionRange(0, editFor('review').value.length);
		await userEvent.keyboard('signoff{Enter}');
		await expect.poll(() => el(Held).textContent).toBe('draft|signoff');
		await expect.poll(() => document.activeElement).toBe(el(Input));
	});

	test(`${mode}: escape in an edit field gives the tag back unchanged`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
		await expect.poll(() => document.activeElement).toBe(editFor('review'));
		editFor('review').setSelectionRange(0, editFor('review').value.length);
		await userEvent.keyboard('scrapped{Escape}');
		await expect.poll(() => el(Held).textContent).toBe('draft|review');
	});

	test(`${mode}: a double-click opens the tag for editing`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		at('itemlabel-draft').dispatchEvent(
			new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }),
		);
		await expect.poll(() => editFor('draft').hidden).toBe(false);
	});

	// The other focus regime: DOM focus is on the tag's delete button, so Enter and
	// Space are that button's own activation and F2 is the key left for opening an
	// edit. The three rows below are that route and the two things it must not take.
	test(`${mode}: F2 on a tag under the walk opens its own field with its words in it`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		closeFor('draft').focus();
		await expect.poll(() => at('item-draft').hasAttribute('ui-highlighted')).toBe(true);
		await userEvent.keyboard('{F2}');
		await expect.poll(() => editFor('draft').hidden).toBe(false);
		await expect.poll(() => document.activeElement).toBe(editFor('draft'));
		expect(editFor('draft').value).toBe('draft');
	});

	test(`${mode}: enter on a focused delete button removes the tag instead of opening it`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		closeFor('draft').focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => el(Held).textContent).toBe('review');
	});

	test(`${mode}: F2 opens nothing on a row that mounts no edit field`, async () => {
		if (mode === 'CSR') await render(DisplayOnly);
		else await renderSSR(DisplayOnly);

		closeFor('green').focus();
		await expect.poll(() => at('item-green').hasAttribute('ui-highlighted')).toBe(true);
		await userEvent.keyboard('{F2}');
		await expect.poll(() => at('item-green').hasAttribute('ui-editing')).toBe(false);
		expect(el(Held).textContent).toBe('red|green|blue');
	});

	test(`${mode}: an edit field is hidden until its own tag is the one being edited`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		expect(editFor('draft').hidden).toBe(true);
		expect(editFor('review').hidden).toBe(true);
	});

	test(`${mode}: a disabled taglist refuses every gesture`, async () => {
		if (mode === 'CSR') await render(Disabled);
		else await renderSSR(Disabled);

		expect(el<HTMLInputElement>(Input).disabled).toBe(true);
		expect(closeFor('locked').disabled).toBe(true);
		closeFor('locked').click();
		await expect.poll(() => el(Held).textContent).toBe('locked');
	});

	test(`${mode}: two taglists on one page answer for their own tags`, async () => {
		if (mode === 'CSR') await render(TwoTagLists);
		else await renderSSR(TwoTagLists);

		await typeInto(page.getByTestId('left-input'), 'pear{Enter}');
		await expect.poll(() => el(page.getByTestId('left-held')).textContent).toBe('apple|pear');
		await expect.poll(() => el(page.getByTestId('right-held')).textContent).toBe('x|y');

		el<HTMLButtonElement>(page.getByTestId('right-itemclose-x')).click();
		await expect.poll(() => el(page.getByTestId('right-held')).textContent).toBe('y');
		await expect.poll(() => el(page.getByTestId('left-held')).textContent).toBe('apple|pear');
	});

	test(`${mode}: the two labels name their own root`, async () => {
		if (mode === 'CSR') await render(TwoTagLists);
		else await renderSSR(TwoTagLists);

		const leftLabel = el(page.getByTestId('left-label')).getAttribute('id');
		const rightLabel = el(page.getByTestId('right-label')).getAttribute('id');
		expect(leftLabel).not.toBe(rightLabel);
		expect(el(page.getByTestId('left-root')).getAttribute('aria-labelledby')).toBe(leftLabel);
		expect(el(page.getByTestId('right-root')).getAttribute('aria-labelledby')).toBe(rightLabel);
	});

	test(`${mode}: every part renders exactly one element`, async () => {
		const result = mode === 'CSR' ? await render(Basic) : await renderSSR(Basic);
		const scope = scopeOf(result);

		for (const id of ['root', 'label', 'input', 'field', 'item-alpha', 'itemclose-alpha']) {
			expect(scope.querySelectorAll(`[data-testid="${id}"]`).length, id).toBe(1);
		}
	});

	test(`${mode}: the hidden form inputs are the only thing the field part renders`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		const inputs = [...el(Field).querySelectorAll('input')];
		expect(inputs.map((one) => one.name)).toEqual(['topics', 'topics']);
		expect(inputs.map((one) => one.value)).toEqual(['alpha', 'beta']);
		expect(inputs.every((one) => one.type === 'hidden')).toBe(true);
	});

	// The two fields answer blur differently on purpose: the add field is where a
	// person is still choosing their words, and the edit field is where they were
	// changing words the row already holds.
	test(`${mode}: blur leaves the add field's words uncommitted and still typed`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await typeInto(Input, 'gamma');
		closeFor('alpha').focus();
		await expect.poll(() => document.activeElement).toBe(closeFor('alpha'));

		// Pressing Enter back in the field is what waits the blur out: the words
		// are still there to commit, so a blur that had taken or dropped them
		// would show here rather than in a value that never moved.
		await typeInto(Input, '{Enter}');
		await expect.poll(() => el(Held).textContent).toBe('alpha|beta|gamma');
		expect(shownTags()).toEqual(['alpha', 'beta', 'gamma']);
	});

	test(`${mode}: blur takes the words an edit field was holding`, async () => {
		if (mode === 'CSR') await render(Editable);
		else await renderSSR(Editable);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
		await expect.poll(() => document.activeElement).toBe(editFor('review'));

		editFor('review').setSelectionRange(0, editFor('review').value.length);
		await userEvent.keyboard('signoff');
		el<HTMLInputElement>(Input).focus();
		await expect.poll(() => el(Held).textContent).toBe('draft|signoff');
	});

	// Where the highlight goes when the tag under it is taken: onto the neighbour
	// while there is one, and back to the caret when the row runs out.
	test(`${mode}: the highlight walks left along the row and lands on the caret when it empties`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}');
		await expect.poll(() => at('item-beta').hasAttribute('ui-highlighted')).toBe(true);

		await userEvent.keyboard('{Delete}');
		await expect.poll(() => el(Held).textContent).toBe('alpha');
		// The row shrank under the highlight, so it lands on what is left.
		await expect.poll(() => at('item-alpha').hasAttribute('ui-highlighted')).toBe(true);

		await userEvent.keyboard('{Delete}');
		await expect.poll(() => el(Held).textContent).toBe('');
		expect(shownTags()).toEqual([]);
		// Nothing left to highlight, so the field's own keys come back: a digit
		// typed now lands as text rather than walking a row that is not there.
		await userEvent.keyboard('x');
		await expect.poll(() => el<HTMLInputElement>(Input).value).toBe('x');
		expect(document.activeElement).toBe(el(Input));
	});
}

// ---------------------------------------------------------------------------
// axe, per scenario. The battery in test-support holds the starter to the same
// checks; these rows cover the shapes it does not mount.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Composition. An IME accepts its candidate with Enter, and both fields here
// treat Enter as a commit: one turns the typed words into a tag, the other takes
// a rename. Neither is what a person choosing 你好 from a candidate list asked
// for, so the accept key has to pass through untouched.
// ---------------------------------------------------------------------------

test('CSR: an IME accept key in the add field does not commit a tag', async () => {
	await render(Basic);
	const field = el<HTMLInputElement>(Input);
	field.focus();

	const compose = composition(field);
	for (const preEdit of ['n', 'ni', 'nihao']) compose.preEdit(preEdit);
	await expect.poll(() => field.value).toBe('nihao');

	compose.press('Enter');
	// The queue is let go of, so a tag that leaked has landed by the time the row
	// is read.
	await drained();
	expect(el(Held).textContent).toBe('alpha|beta');
	expect(shownTags()).toEqual(['alpha', 'beta']);
	// The pre-edit is still in the field, waiting for its candidate.
	expect(field.value).toBe('nihao');

	// The candidate lands, and the Enter after the composition is the commit.
	compose.commit('你好');
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => el(Held).textContent).toBe('alpha|beta|你好');
	await expect.poll(() => field.value).toBe('');
});

// The delimiter scan is the field's other commit path, and it runs on every
// input event. A pre-edit is not typed words yet, so a delimiter sitting inside
// one is not a tag boundary: tearing 'ni,hao' into a tag would destroy the
// composition the person is still in the middle of.
test('CSR: a delimiter inside a pre-edit does not commit a tag', async () => {
	await render(Basic);
	const field = el<HTMLInputElement>(Input);
	field.focus();

	const compose = composition(field);
	compose.preEdit('ni,hao');
	// The queue is let go of, so a tag that leaked has landed by the time the row
	// is read.
	await drained();
	expect(el(Held).textContent).toBe('alpha|beta');
	expect(shownTags()).toEqual(['alpha', 'beta']);
	// The pre-edit is intact: nothing was taken out from under it, and no
	// write-back replaced it with the family's own idea of the text.
	expect(field.value).toBe('ni,hao');

	// The candidate lands whole, and it is one tag when Enter takes it.
	compose.commit('你好');
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => el(Held).textContent).toBe('alpha|beta|你好');
});

for (const mode of MODES) {
	test(`${mode}: a composed tag is taken by Enter, twice in a row`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		const field = el<HTMLInputElement>(Input);
		field.focus();

		for (const [preEdit, word, held] of [
			['nihao', '你好', 'alpha|beta|你好'],
			['shijie', '世界', 'alpha|beta|你好|世界'],
		] as const) {
			const compose = composition(field);
			compose.preEdit(preEdit);
			compose.commit(word);
			await userEvent.keyboard('{Enter}');
			await expect.poll(() => el(Held).textContent).toBe(held);
			await expect.poll(() => field.value).toBe('');
		}
	});
}

test('CSR: a delimiter in the composed words splits them when Enter takes them', async () => {
	await render(Basic);
	const field = el<HTMLInputElement>(Input);
	field.focus();

	composition(field).commit('你好,世');
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => el(Held).textContent).toBe('alpha|beta|你好|世');
	await expect.poll(() => field.value).toBe('');
});

// A write that changes the field's text ends the composition in every browser.
test('CSR: nothing is written into the field while a composition is open', async () => {
	await render(Basic);
	const field = el<HTMLInputElement>(Input);
	field.focus();

	const text = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
	const written: string[] = [];
	Object.defineProperty(field, 'value', {
		configurable: true,
		get: () => text.get!.call(field),
		set: (next: string) => {
			if (next !== text.get!.call(field)) written.push(next);
			text.set!.call(field, next);
		},
	});

	const compose = composition(field);
	const steps = ['n', 'ni', 'nih', 'niha', 'nihao', 'niha'];
	for (const step of steps) compose.preEdit(step);
	await drained();
	expect(written).toEqual(steps);
	expect(field.value).toBe('niha');
});

test('CSR: an IME accept key in an edit field does not take the rename', async () => {
	await render(Editable);
	await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
	await expect.poll(() => document.activeElement).toBe(editFor('review'));
	// Captured before the rename: the testid follows the tag's own words.
	const field = editFor('review');

	const compose = composition(field);
	compose.preEdit('nihao');
	await expect.poll(() => field.value).toBe('nihao');

	compose.press('Enter');
	await drained();
	expect(field.hidden).toBe(false);
	expect(el(Held).textContent).toBe('draft|review');
	expect(document.activeElement).toBe(field);

	compose.commit('你好');
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => el(Held).textContent).toBe('draft|你好');
});

// Escape inside a composition is the IME's own cancel - it drops the pre-edit and
// leaves the field - so it must not be the row's cancel either.
test('CSR: an escape inside a composition cancels neither field', async () => {
	await render(Editable);
	await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
	await expect.poll(() => document.activeElement).toBe(editFor('review'));
	const field = editFor('review');

	const compose = composition(field);
	compose.preEdit('nihao');
	await expect.poll(() => field.value).toBe('nihao');

	compose.press('Escape');
	await drained();
	expect(field.hidden).toBe(false);
	expect(el(Held).textContent).toBe('draft|review');
});

test('CSR: axe finds nothing in the starter', async () => {
	await expectNoAxeViolations(scopeOf(await render(Basic)), 'the starter is showing');
});

test('CSR: axe finds nothing in a display-only row', async () => {
	await expectNoAxeViolations(scopeOf(await render(DisplayOnly)), 'a display-only row is showing');
});

test('CSR: axe finds nothing in an editable list', async () => {
	await expectNoAxeViolations(scopeOf(await render(Editable)), 'an editable list is showing');
});

test('CSR: axe finds nothing in a capped list', async () => {
	await expectNoAxeViolations(scopeOf(await render(Capped)), 'a capped list is showing');
});

test('CSR: axe finds nothing in a disabled list', async () => {
	await expectNoAxeViolations(scopeOf(await render(Disabled)), 'a disabled list is showing');
});

test('CSR: axe finds nothing in a form', async () => {
	await expectNoAxeViolations(scopeOf(await render(TopicsForm)), 'a form is showing');
});

test('CSR: axe finds nothing while a tag is open for editing', async () => {
	const result = await render(Editable);
	await pressAtCaret(el<HTMLInputElement>(Input), 0, '{ArrowLeft}{Enter}');
	await expect.poll(() => editFor('review').hidden).toBe(false);
	await expectNoAxeViolations(scopeOf(result), 'a tag is open for editing');
});
