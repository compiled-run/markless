import { render, renderCsrIslands, renderSSR, renderSSRIslands } from '@markless/vitest-browser';
import { page, userEvent } from 'vite-plus/test/browser';
import { expect, test } from 'vitest';
import { Basic } from './scenarios/basic.tsrx';
import { LongList } from './scenarios/long-list.tsrx';
import { LongOpenList } from './scenarios/long-open-list.tsrx';
import { OpenList } from './scenarios/open-list.tsrx';
import { OptionalOption } from './scenarios/optional-option.tsrx';
import { OptionsFromData } from './scenarios/options-from-data.tsrx';
import { PointerList } from './scenarios/pointer-list.tsrx';
import { Prefilled } from './scenarios/prefilled.tsrx';
import { SignupForm } from './scenarios/signup-form.tsrx';
import { TwoSelects } from './scenarios/two-selects.tsrx';
import { UnavailableOptions } from './scenarios/unavailable-options.tsrx';
import { WithOnChange } from './scenarios/with-onchange.tsrx';
import { WithoutOnChange } from './scenarios/without-onchange.tsrx';
import { assistiveActivate } from '../../test-support/assistive-activation.ts';

const Root = page.getByTestId('root');
const Label = page.getByTestId('label');
const Trigger = page.getByTestId('trigger');
const Content = page.getByTestId('content');
const Apple = page.getByTestId('apple');
const AppleLabel = page.getByTestId('apple-itemlabel');
const AppleIndicator = page.getByTestId('apple-itemindicator');
const Banana = page.getByTestId('banana');
const BananaIndicator = page.getByTestId('banana-itemindicator');
const Cherry = page.getByTestId('cherry');
const CherryIndicator = page.getByTestId('cherry-itemindicator');
const LockedRoot = page.getByTestId('locked-root');
const LockedTrigger = page.getByTestId('locked-trigger');
const LockedPremium = page.getByTestId('locked-premium');
const LockedPremiumIndicator = page.getByTestId('locked-premium-itemindicator');
const Field = page.getByTestId('field');
const Monthly = page.getByTestId('monthly');
const Annual = page.getByTestId('annual');
const Submitted = page.getByTestId('submitted');
const LeftTrigger = page.getByTestId('left-trigger');
const LeftContent = page.getByTestId('left-content');
const LeftBanana = page.getByTestId('left-banana');
const LeftBananaIndicator = page.getByTestId('left-banana-itemindicator');
const RightContent = page.getByTestId('right-content');
const RightBasicIndicator = page.getByTestId('right-basic-itemindicator');
const Value = page.getByTestId('value');
const Calls = page.getByTestId('calls');
const Opens = page.getByTestId('opens');
const After = page.getByTestId('after');

// The SSR harness rewrites a literal `renderSSR` call site, so each test must branch
// on the mode rather than take the mount by reference.
const MODES = ['CSR', 'SSR'] as const;

function el<T extends Element = HTMLElement>(locator: { element(): Element | null }) {
	const found = locator.element();
	if (!found) throw new Error('Expected the part to be on the page.');
	return found as T;
}

// A real submit would navigate the test iframe, so the event is dispatched instead.
function submit() {
	el(page.getByTestId('form')).dispatchEvent(
		new Event('submit', { bubbles: true, cancelable: true }),
	);
	return el(Submitted);
}

// The listbox stays `hidden` until the open cell reaches the DOM, so the roving
// focus moves one frame later and the caller must wait for aria-expanded.
async function openWith(key: string) {
	el(Trigger).focus();
	await userEvent.keyboard(key);
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
}

async function focused() {
	return document.activeElement as HTMLElement;
}

function expectBasicRendered() {
	expect(el(Trigger).tagName).toBe('BUTTON');
	expect(el(Trigger).hasAttribute('role')).toBe(false);
	expect(el(Trigger).getAttribute('aria-haspopup')).toBe('listbox');
	expect(el(Trigger).getAttribute('aria-expanded')).toBe('false');
	expect(el(Content).getAttribute('role')).toBe('listbox');
	// Closed hides the popup and never detaches it, so aria-controls always resolves.
	expect(el<HTMLElement>(Content).hidden).toBe(true);
	expect(el(Root).getAttribute('ui-closed')).toBe('');
	expect(el(Root).hasAttribute('ui-open')).toBe(false);

	expect(page.getByRole('option', { includeHidden: true }).elements().length).toBe(3);
	for (const option of [Apple, Banana, Cherry]) {
		expect(el(option).getAttribute('aria-selected')).toBe('false');
		expect(el(option).getAttribute('aria-disabled')).toBe('false');
		expect(el(option).getAttribute('tabindex')).toBe('-1');
		expect(el(option).hasAttribute('ui-selected')).toBe(false);
	}
}

// The id is minted from the handle the label part binds, so a select written
// without a label part carries no dangling reference.
function expectNamedWithNoDanglingIdref() {
	const labelId = el(Label).getAttribute('id');
	const contentId = el(Content).getAttribute('id');
	expect(labelId).toBeTruthy();
	expect(contentId).toBeTruthy();
	expect(el(Trigger).getAttribute('aria-labelledby')).toBe(labelId);
	expect(el(Trigger).getAttribute('aria-controls')).toBe(contentId);
	expect(el(Content).getAttribute('aria-labelledby')).toBe(labelId);
	expect(document.getElementById(labelId as string)).toBe(el(Label));
	expect(document.getElementById(contentId as string)).toBe(el(Content));
}

function expectOneElementPerPart() {
	expect(el(Root).children.length).toBe(3);
	expect(el(Root).children[0]).toBe(el(Label));
	expect(el(Root).children[1]).toBe(el(Trigger));
	expect(el(Root).children[2]).toBe(el(Content));
	expect(el(Content).children.length).toBe(3);
	expect(el(Apple).children.length).toBe(2);
	expect(el(Apple).children[0]).toBe(el(AppleLabel));
	expect(el(Apple).children[1]).toBe(el(AppleIndicator));
	expect(el(AppleIndicator).getAttribute('aria-hidden')).toBe('true');
}

function expectPrefilledRendered() {
	expect(el(Banana).getAttribute('aria-selected')).toBe('true');
	expect(el(Banana).getAttribute('ui-selected')).toBe('');
	expect(el(BananaIndicator).hasAttribute('ui-hidden')).toBe(false);

	expect(el(Apple).getAttribute('aria-selected')).toBe('false');
	expect(el(AppleIndicator).getAttribute('ui-hidden')).toBe('');
	expect(el(CherryIndicator).getAttribute('ui-hidden')).toBe('');
}

async function expectTriggerOpensAndCloses() {
	el(Trigger).click();
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);
	expect(el(Root).getAttribute('ui-open')).toBe('');

	el(Trigger).click();
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('false');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
}

async function expectOptionChoosesAndCloses() {
	el(Trigger).click();
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);

	el(Banana).click();
	await expect.poll(() => el(Banana).getAttribute('aria-selected')).toBe('true');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	expect(el(Apple).getAttribute('aria-selected')).toBe('false');
}

async function expectChoosingOneUnchoosesTheOther() {
	el(Banana).click();
	await expect.poll(() => el(Banana).getAttribute('aria-selected')).toBe('true');
	el(Apple).click();
	await expect.poll(() => el(Apple).getAttribute('aria-selected')).toBe('true');
	await expect.poll(() => el(Banana).getAttribute('aria-selected')).toBe('false');
}

function expectDisabledRendered() {
	expect(el(Banana).getAttribute('aria-disabled')).toBe('true');
	expect(el(Banana).getAttribute('ui-disabled')).toBe('');
	expect(el(Apple).getAttribute('aria-disabled')).toBe('false');

	expect(el(LockedRoot).getAttribute('ui-disabled')).toBe('');
	expect(el<HTMLButtonElement>(LockedTrigger).disabled).toBe(true);
	// A locked select locks every option inside it, not only its trigger.
	expect(el(LockedPremium).getAttribute('aria-disabled')).toBe('true');
}

async function expectDisabledBlocks() {
	el(Banana).click();
	el(LockedPremium).click();
	// Give a dispatch the room a real choice gets before reading.
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(el(Banana).getAttribute('aria-selected')).toBe('false');
	expect(el(LockedPremiumIndicator).getAttribute('ui-hidden')).toBe('');
}

function expectFormConfigRendered() {
	// The hidden native control is the only thing a form sees, and it is out of both
	// the tab order and the accessibility tree.
	expect(el(Field).tagName).toBe('SELECT');
	expect(el(Field).getAttribute('aria-hidden')).toBe('true');
	expect(el<HTMLSelectElement>(Field).tabIndex).toBe(-1);
	expect(el<HTMLSelectElement>(Field).name).toBe('plan');
	expect(el<HTMLSelectElement>(Field).required).toBe(true);
	expect(el(Root).getAttribute('ui-required')).toBe('');
	expect(getComputedStyle(el(Field).parentElement as Element).position).toBe('absolute');
}

async function expectChosenOptionSubmits() {
	await expect.poll(() => submit().textContent).toBe('{"plan":""}');

	el(Annual).click();
	await expect.poll(() => submit().textContent).toBe('{"plan":"annual"}');

	el(Monthly).click();
	await expect.poll(() => submit().textContent).toBe('{"plan":"monthly"}');
}

async function expectConsumerCallbacksCarryTheirValue() {
	expect(el(Calls).textContent).toBe('0');
	expect(el(Value).textContent).toBe('');

	el(Trigger).click();
	await expect.poll(() => el(Opens).textContent).toBe('o');

	el(Banana).click();
	await expect.poll(() => el(Value).textContent).toBe('banana');
	await expect.poll(() => el(Calls).textContent).toBe('1');
	// Choosing closes, so the open callback hears about that too.
	await expect.poll(() => el(Opens).textContent).toBe('oc');

	// Choosing what is already chosen is not a change, so nothing is announced.
	el(Trigger).click();
	el(Banana).click();
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(el(Calls).textContent).toBe('1');
}

// A real pointer, not `.click()`: a synthesised click carries no pointer, and the
// question here is where focus goes once the option the pointer focused is hidden.
async function expectPointerChoiceHandsFocusBack() {
	await userEvent.click(Trigger);
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);

	await userEvent.click(Banana);
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await expect.poll(() => el(Value).textContent).toBe('banana');
	await expect.poll(() => el(Calls).textContent).toBe('1');
	await expect.poll(async () => await focused()).toBe(el(Trigger));
	expect(el(Calls).textContent).toBe('1');
}

async function expectAPressOutsideDismissesTheList() {
	el(Trigger).click();
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);

	document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('false');
}

// A real pointer on something outside the root: the list closes, nothing is chosen,
// and the close is reported to the consumer.
async function expectARealClickOutsideDismissesTheList() {
	await userEvent.click(Trigger);
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);

	await userEvent.click(Calls);
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await expect.poll(() => el(Opens).textContent).toBe('oc');
	expect(el(Calls).textContent).toBe('0');
	expect(el(Value).textContent).toBe('');
}

async function expectPressingTheTriggerOfAnOpenListClosesItAndLeavesItClosed() {
	await userEvent.click(Trigger);
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);

	await userEvent.click(Trigger);
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(el<HTMLElement>(Content).hidden).toBe(true);
	expect(el(Trigger).getAttribute('aria-expanded')).toBe('false');
}

async function expectEscapeClosesWithoutChoosingAndHandsFocusBack() {
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Apple));
	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Banana));

	await userEvent.keyboard('{Escape}');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await expect.poll(async () => await focused()).toBe(el(Trigger));
	expect(el(Calls).textContent).toBe('0');
	expect(el(Value).textContent).toBe('');
}

// Tab never chooses: the value stays whatever was last chosen and focus keeps its
// native move, the Radix and React Aria rule rather than the APG's commit-on-Tab.
async function expectTabClosesWithoutChoosing() {
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Apple));
	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Banana));

	await userEvent.keyboard('{Tab}');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(el(Calls).textContent).toBe('0');
	expect(el(Value).textContent).toBe('');
	expect(el(Banana).getAttribute('aria-selected')).toBe('false');
	expect(document.activeElement).toBe(el(After));
}

async function expectOmittedCallbacksStillChoose() {
	el(Trigger).click();
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);
	el(Banana).click();
	await expect.poll(() => el(Banana).getAttribute('aria-selected')).toBe('true');
}

async function expectSelectsStayIsolated() {
	el(LeftTrigger).click();
	await expect.poll(() => el<HTMLElement>(LeftContent).hidden).toBe(false);
	expect(el<HTMLElement>(RightContent).hidden).toBe(true);

	el(LeftBanana).click();
	await expect.poll(() => el(LeftBanana).getAttribute('aria-selected')).toBe('true');
	expect(el(LeftBananaIndicator).hasAttribute('ui-hidden')).toBe(false);
	expect(el(RightBasicIndicator).getAttribute('ui-hidden')).toBe('');
}

for (const mode of MODES) {
	test(`${mode}: the starter renders a named trigger over a hidden listbox`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		expectBasicRendered();
	});

	test(`${mode}: every IDREF the family writes resolves to a real element`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		expectNamedWithNoDanglingIdref();
	});

	test(`${mode}: every part renders exactly one element`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		expectOneElementPerPart();
	});

	test(`${mode}: a prefilled value marks exactly that option`, async () => {
		if (mode === 'CSR') await render(Prefilled);
		else await renderSSR(Prefilled);
		expectPrefilledRendered();
	});

	test(`${mode}: the trigger opens the popup and closes it again`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		await expectTriggerOpensAndCloses();
	});

	test(`${mode}: clicking an option chooses it and closes the popup`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		await expectOptionChoosesAndCloses();
	});

	test(`${mode}: choosing one option unchooses the other`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		await expectChoosingOneUnchoosesTheOther();
	});

	test(`${mode}: an unavailable option and a locked select render their flags`, async () => {
		if (mode === 'CSR') await render(UnavailableOptions);
		else await renderSSR(UnavailableOptions);
		expectDisabledRendered();
	});

	test(`${mode}: an unavailable option and a locked select cannot be chosen`, async () => {
		if (mode === 'CSR') await render(UnavailableOptions);
		else await renderSSR(UnavailableOptions);
		await expectDisabledBlocks();
	});

	test(`${mode}: the form carries the select's name and a hidden native control`, async () => {
		if (mode === 'CSR') await render(SignupForm);
		else await renderSSR(SignupForm);
		expectFormConfigRendered();
	});

	test(`${mode}: only the chosen option appears in what the form submits`, async () => {
		if (mode === 'CSR') await render(SignupForm);
		else await renderSSR(SignupForm);
		await expectChosenOptionSubmits();
	});

	test(`${mode}: the consumer callbacks are called once with the new value`, async () => {
		if (mode === 'CSR') await render(WithOnChange);
		else await renderSSR(WithOnChange);
		await expectConsumerCallbacksCarryTheirValue();
	});

	test(`${mode}: a pointer choice closes the popup and hands focus back to the trigger`, async () => {
		if (mode === 'CSR') await render(WithOnChange);
		else await renderSSR(WithOnChange);
		await expectPointerChoiceHandsFocusBack();
	});

	test(`${mode}: a press outside the open listbox dismisses it`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		await expectAPressOutsideDismissesTheList();
	});

	test(`${mode}: a real click outside the open listbox closes it and chooses nothing`, async () => {
		if (mode === 'CSR') await render(WithOnChange);
		else await renderSSR(WithOnChange);
		await expectARealClickOutsideDismissesTheList();
	});

	test(`${mode}: a pointer press on the trigger of an open listbox closes it and leaves it closed`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);
		await expectPressingTheTriggerOfAnOpenListClosesItAndLeavesItClosed();
	});

	test(`${mode}: successive trigger clicks toggle without a cooldown`, async () => {
		if (mode === 'CSR') await render(WithOnChange);
		else await renderSSR(WithOnChange);
		for (let click = 0; click < 6; click++) {
			await userEvent.click(Trigger);
			await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(click % 2 === 1);
		}
		expect(el(Opens).textContent).toBe('ocococ');
	});

	test(`${mode}: Escape closes the listbox without choosing and hands focus back to the trigger`, async () => {
		if (mode === 'CSR') await render(WithOnChange);
		else await renderSSR(WithOnChange);
		await expectEscapeClosesWithoutChoosingAndHandsFocusBack();
	});

	test(`${mode}: Tab out of the open listbox closes it without choosing`, async () => {
		if (mode === 'CSR') await render(WithOnChange);
		else await renderSSR(WithOnChange);
		await expectTabClosesWithoutChoosing();
	});

	test(`${mode}: omitted callbacks still choose and still open`, async () => {
		if (mode === 'CSR') await render(WithoutOnChange);
		else await renderSSR(WithoutOnChange);
		await expectOmittedCallbacksStillChoose();
	});

	test(`${mode}: a gesture in one select leaves the other select alone`, async () => {
		if (mode === 'CSR') await render(TwoSelects);
		else await renderSSR(TwoSelects);
		await expectSelectsStayIsolated();
	});

	test(`${mode}: the listbox carries thirteen options, aria-at's reference count`, async () => {
		if (mode === 'CSR') await render(LongList);
		else await renderSSR(LongList);
		expect(page.getByRole('option', { includeHidden: true }).elements().length).toBe(13);
	});

	test(`${mode}: the page keys move the roving focus ten options and stop at the ends`, async () => {
		if (mode === 'CSR') await render(LongOpenList);
		else await renderSSR(LongOpenList);

		el<HTMLElement>(Apple).focus();
		await userEvent.keyboard('{PageDown}');
		await expect.poll(async () => await focused()).toBe(el(page.getByTestId('lemon')));
		await userEvent.keyboard('{PageDown}');
		await expect.poll(async () => await focused()).toBe(el(page.getByTestId('peach')));
		await userEvent.keyboard('{PageUp}');
		await expect.poll(async () => await focused()).toBe(el(Banana));
	});

	test(`${mode}: a select handed over open renders its popup showing`, async () => {
		if (mode === 'CSR') await render(OpenList);
		else await renderSSR(OpenList);
		expect(el(Trigger).getAttribute('aria-expanded')).toBe('true');
		expect(el<HTMLElement>(Content).hidden).toBe(false);
	});

	test(`${mode}: an option offered by a once-decided arm is a real option`, async () => {
		if (mode === 'CSR') await render(OptionalOption);
		else await renderSSR(OptionalOption);
		expect(page.getByRole('option', { includeHidden: true }).elements().length).toBe(2);
		expect(el(page.getByTestId('lifetime')).getAttribute('aria-selected')).toBe('false');
	});
}

// A key that opens the popup also decides where the roving focus lands: the chosen
// option if there is one, else the first for a downward key and the last for an up.
test('CSR: ArrowDown opens the popup and lands on the first option', async () => {
	await render(Basic);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Apple));
	expect(el(Apple).getAttribute('aria-selected')).toBe('false');
});

test('CSR: ArrowUp opens the popup and lands on the last option', async () => {
	await render(Basic);
	await openWith('{ArrowUp}');
	await expect.poll(async () => await focused()).toBe(el(Cherry));
});

// Enter and Space reach the popup through the button's own activation, because
// preventDefault() from a deferred handler cannot suppress the native click. The
// landing is therefore asked for from that click, which is the dispatch that opens.
test('CSR: Enter and Space open the popup and land on the first option', async () => {
	await render(Basic);
	await openWith('{Enter}');
	await expect.poll(async () => await focused()).toBe(el(Apple));

	await userEvent.keyboard('{Escape}');
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('false');
	await openWith(' ');
	await expect.poll(async () => await focused()).toBe(el(Apple));
});

// A screen reader activates the trigger with a click indistinguishable from a mouse's, so every opening lands in the list.
test('CSR: a screen reader activation opens the popup and lands on the first option', async () => {
	await render(Basic);
	el(Trigger).focus();
	assistiveActivate(el(Trigger));
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
	await expect.poll(async () => await focused()).toBe(el(Apple));
});

test('SSR: a screen reader activation opens the popup and lands on the first option', async () => {
	await renderSSR(Basic);
	el(Trigger).focus();
	assistiveActivate(el(Trigger));
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
	await expect.poll(async () => await focused()).toBe(el(Apple));
});

test('CSR: a pointer click opens the popup with focus on an option', async () => {
	await render(Basic);
	await userEvent.click(el(Trigger));
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
	await expect.poll(async () => await focused()).toBe(el(Apple));
});

test('CSR: Home and End open the popup on the first and the last option', async () => {
	await render(Basic);
	await openWith('{Home}');
	await expect.poll(async () => await focused()).toBe(el(Apple));

	await userEvent.keyboard('{Escape}');
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('false');
	await openWith('{End}');
	await expect.poll(async () => await focused()).toBe(el(Cherry));
});

test('CSR: opening a select that already has a choice lands on the chosen option', async () => {
	await render(Prefilled);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Banana));
});

test('CSR: Alt+ArrowDown opens the popup and leaves focus on the trigger', async () => {
	await render(Basic);
	el(Trigger).focus();
	await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(document.activeElement).toBe(el(Trigger));
});

test('CSR: the arrow walk skips an option nobody may choose', async () => {
	await render(UnavailableOptions);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Apple));

	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Cherry));
});

// Unlike a radio group, moving the highlight is not choosing: a reader that says
// "selected" after an arrow means the arrow handler committed.
test('CSR: ArrowDown inside the open listbox moves the highlight and changes nothing', async () => {
	await render(Basic);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Apple));

	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Banana));
	expect(el(Apple).getAttribute('aria-selected')).toBe('false');
	expect(el(Banana).getAttribute('aria-selected')).toBe('false');

	await userEvent.keyboard('{ArrowUp}');
	await expect.poll(async () => await focused()).toBe(el(Apple));
	expect(el(Banana).getAttribute('aria-selected')).toBe('false');
});

test('CSR: Home and End inside the open listbox reach the ends and stop there', async () => {
	await render(Basic);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Apple));

	await userEvent.keyboard('{End}');
	await expect.poll(async () => await focused()).toBe(el(Cherry));
	await userEvent.keyboard('{ArrowDown}');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(document.activeElement).toBe(el(Cherry));

	await userEvent.keyboard('{Home}');
	await expect.poll(async () => await focused()).toBe(el(Apple));
	await userEvent.keyboard('{ArrowUp}');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(document.activeElement).toBe(el(Apple));
});

test('CSR: Enter commits the highlighted option, closes, and hands focus back', async () => {
	await render(Basic);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Apple));

	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Banana));
	await userEvent.keyboard('{Enter}');
	await expect.poll(() => el(Banana).getAttribute('aria-selected')).toBe('true');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await expect.poll(async () => await focused()).toBe(el(Trigger));
});

test('CSR: Escape closes the popup and leaves the value untouched', async () => {
	await render(Prefilled);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Banana));

	// Move the highlight first: this row catches an Escape that commits it.
	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(Cherry));
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	await expect.poll(async () => await focused()).toBe(el(Trigger));
	expect(el(Banana).getAttribute('aria-selected')).toBe('true');
	expect(el(Cherry).getAttribute('aria-selected')).toBe('false');
});

// Alt+ArrowDown opens and leaves focus on the trigger, where the listbox's own key
// table cannot hear the Escape; the overlay stack reports it instead.
test('CSR: Escape with focus still on the trigger closes the open listbox', async () => {
	await render(Basic);
	el(Trigger).focus();
	await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(false);
	expect(document.activeElement).toBe(el(Trigger));

	await userEvent.keyboard('{Escape}');
	await expect.poll(() => el<HTMLElement>(Content).hidden).toBe(true);
	expect(document.activeElement).toBe(el(Trigger));
});

// Typeahead is two graph cells and a Date.now() comparison, over a 750ms window.
test('CSR: typing a letter on the closed trigger opens on the first match', async () => {
	await render(LongList);
	el(Trigger).focus();
	await userEvent.keyboard('c');
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('cherry')));
});

test('CSR: a second letter inside the window narrows the match', async () => {
	await render(LongList);
	el(Trigger).focus();
	await userEvent.keyboard('b');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('banana')));

	await userEvent.keyboard('l');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('blackberry')));
	await userEvent.keyboard('u');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('blueberry')));
});

test('CSR: a letter typed after the window starts a new search', async () => {
	await render(LongList);
	el(Trigger).focus();
	await userEvent.keyboard('b');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('banana')));

	// Past 750ms the buffer is stale, so `l` is a fresh search and not `bl`.
	await new Promise((resolve) => setTimeout(resolve, 900));
	await userEvent.keyboard('l');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('lemon')));
});

test('CSR: typing inside the open listbox moves the highlight without choosing', async () => {
	await render(LongList);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('apple')));

	await userEvent.keyboard('m');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('mango')));
	expect(el(page.getByTestId('mango')).getAttribute('aria-selected')).toBe('false');
});

// The indicator sits inside the option and is aria-hidden, so its words are not
// the option's words. Matching on raw textContent would make "Chosen" typeable.
test('CSR: typeahead matches the option text, not its aria-hidden decoration', async () => {
	await render(Basic);
	el(Trigger).focus();
	await userEvent.keyboard('c');
	await expect.poll(async () => await focused()).toBe(el(Cherry));
});

test('CSR: the hidden native control is never reached by Tab', async () => {
	await render(SignupForm);
	el(Trigger).focus();
	await userEvent.keyboard('{Escape}');
	await userEvent.keyboard('{Tab}');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(document.activeElement).not.toBe(el(Field));
});

test('CSR: options from a keyed loop each get their own instance', async () => {
	await render(OptionsFromData);
	const rows = page.getByTestId('row').elements();
	expect(rows.length).toBe(3);

	(rows[1] as HTMLElement).click();
	await expect.poll(() => page.getByTestId('row').elements()[1]?.getAttribute('aria-selected')).toBe(
		'true',
	);
	expect(page.getByTestId('row').elements()[0]?.getAttribute('aria-selected')).toBe('false');
	expect(page.getByTestId('row').elements()[2]?.getAttribute('aria-selected')).toBe('false');
});

test('CSR: an arrow key walks a looped listbox', async () => {
	await render(OptionsFromData);
	await openWith('{ArrowDown}');
	const rows = page.getByTestId('row').elements();
	await expect.poll(async () => await focused()).toBe(rows[0]);

	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(rows[1]);
});

// A chord is the page's own shortcut - select-all, paste, a consumer hotkey - and
// never a search. Matching on the printable key alone makes Cmd+A open the list and
// hunt for "a", which is both a stolen shortcut and a listbox nobody asked for.
test('CSR: a chord on the closed trigger is not typeahead', async () => {
	await render(LongList);
	// A lazily loaded key handler cannot be shown inert until it has been shown live:
	// without this the first chord's quiet is only the module still arriving.
	await openWith('{ArrowDown}');
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('false');

	el(Trigger).focus();
	await userEvent.keyboard('{Control>}a{/Control}');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(el(Trigger).getAttribute('aria-expanded')).toBe('false');

	await userEvent.keyboard('{Meta>}c{/Meta}');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(el(Trigger).getAttribute('aria-expanded')).toBe('false');
});

test('CSR: a chord inside the open listbox leaves the roving focus where it was', async () => {
	await render(LongList);
	await openWith('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('apple')));

	// The listbox owns a key handler of its own, so it needs its own warming step.
	await userEvent.keyboard('{ArrowDown}');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('apricot')));
	await userEvent.keyboard('{ArrowUp}');
	await expect.poll(async () => await focused()).toBe(el(page.getByTestId('apple')));

	await userEvent.keyboard('{Control>}m{/Control}');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(document.activeElement).toBe(el(page.getByTestId('apple')));

	await userEvent.keyboard('{Meta>}m{/Meta}');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(document.activeElement).toBe(el(page.getByTestId('apple')));
});

// Banana is the only option starting with "b" and nobody may choose it, so the
// buffer matches nothing: the list opens and the focus has nowhere to go.
test('CSR: typeahead never lands on an option nobody may choose', async () => {
	await render(UnavailableOptions);
	el(Trigger).focus();

	await userEvent.keyboard('b');
	await expect.poll(() => el(Trigger).getAttribute('aria-expanded')).toBe('true');
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(document.activeElement).not.toBe(el(Banana));
	expect(el(Banana).getAttribute('aria-selected')).toBe('false');
});

test('CSR: the hidden native control carries the choice, and a form reset leaves it there', async () => {
	await render(SignupForm);
	expect(el<HTMLSelectElement>(Field).value).toBe('');

	el(Annual).click();
	await expect.poll(() => el<HTMLSelectElement>(Field).value).toBe('annual');

	// One option, whose own text is the value: a reset re-picks the same option, so
	// the control the form reads cannot drift away from what the family holds.
	el<HTMLFormElement>(page.getByTestId('form')).reset();
	expect(el<HTMLSelectElement>(Field).value).toBe('annual');
	expect(el(Annual).getAttribute('aria-selected')).toBe('true');
	await expect.poll(() => submit().textContent).toBe('{"plan":"annual"}');
});

// Two islands of one composed page, the shape a docs page mounts demos in. An
// outside press has to reach the overlay stack through the island resume path
// exactly as it does under a plain mount, and only one list may be open at a time
// across the islands.
type IslandMount = 'SSR islands' | 'CSR islands';
const ISLAND_MOUNTS: ReadonlyArray<IslandMount> = ['SSR islands', 'CSR islands'];

async function mountTwoSelectIslands(mount: IslandMount) {
	if (mount === 'SSR islands') await renderSSRIslands([Basic, Basic]);
	else await renderCsrIslands([Basic, Basic]);
	const triggers = [...document.querySelectorAll<HTMLElement>('[data-testid="trigger"]')];
	const contents = [...document.querySelectorAll<HTMLElement>('[data-testid="content"]')];
	expect(triggers).toHaveLength(2);
	expect(contents).toHaveLength(2);
	// An open listbox anchors below its trigger, where the next island sits; a real
	// click needs a clear hit target, so the islands are spaced past it.
	for (const trigger of triggers)
		trigger.closest<HTMLElement>('[data-testid="root"]')!.style.paddingBlockEnd = '20rem';
	return { triggers, contents };
}

function watchRejections() {
	const raised: string[] = [];
	const onRejection = (event: PromiseRejectionEvent) => {
		event.preventDefault();
		raised.push(String(event.reason));
	};
	window.addEventListener('unhandledrejection', onRejection);
	return {
		raised,
		release: () => window.removeEventListener('unhandledrejection', onRejection),
	};
}

// A sibling above the container: outside both islands, like a docs page's heading.
function outsideElement() {
	const outside = document.createElement('button');
	outside.type = 'button';
	outside.textContent = 'Outside';
	document.body.prepend(outside);
	return outside;
}

for (const mount of ISLAND_MOUNTS) {
	test(`${mount}: a real click outside both islands closes the open listbox and chooses nothing`, async () => {
		const { triggers, contents } = await mountTwoSelectIslands(mount);
		const outside = outsideElement();
		const watch = watchRejections();
		try {
			await userEvent.click(page.elementLocator(triggers[0]!));
			await expect.poll(() => contents[0]!.hidden).toBe(false);

			await userEvent.click(page.elementLocator(outside));
			await expect.poll(() => contents[0]!.hidden).toBe(true);
			expect(triggers[0]!.getAttribute('aria-expanded')).toBe('false');
			expect(triggers[0]!.textContent).toBe('Choose a Fruit');
			for (const option of document.querySelectorAll('[role="option"]'))
				expect(option.getAttribute('aria-selected')).toBe('false');
			await new Promise((resolve) => setTimeout(resolve, 150));
			expect(watch.raised).toEqual([]);
		} finally {
			watch.release();
			outside.remove();
		}
	});

	test(`${mount}: a real click on the other island's trigger closes the first list and opens the second`, async () => {
		const { triggers, contents } = await mountTwoSelectIslands(mount);
		const watch = watchRejections();
		try {
			await userEvent.click(page.elementLocator(triggers[0]!));
			await expect.poll(() => contents[0]!.hidden).toBe(false);

			await userEvent.click(page.elementLocator(triggers[1]!));
			await expect.poll(() => contents[1]!.hidden).toBe(false);
			await expect.poll(() => contents[0]!.hidden).toBe(true);
			expect(triggers[0]!.getAttribute('aria-expanded')).toBe('false');
			expect(triggers[1]!.getAttribute('aria-expanded')).toBe('true');
			await new Promise((resolve) => setTimeout(resolve, 150));
			expect(watch.raised).toEqual([]);
		} finally {
			watch.release();
		}
	});
}

const PointerContent = page.getByTestId('content');
const North = page.getByTestId('north');
const South = page.getByTestId('south');
const East = page.getByTestId('east');
const West = page.getByTestId('west');
const Valley = page.getByTestId('valley');

let pointerSteps = 0;

/** A mouse moving over `target`, each call to a new place unless `init` names one. */
function pointerMove(target: Element, init: PointerEventInit = {}) {
	pointerSteps += 1;
	target.dispatchEvent(
		new PointerEvent('pointermove', {
			bubbles: true,
			pointerType: 'mouse',
			clientX: pointerSteps,
			clientY: pointerSteps,
			...init,
		}),
	);
}

async function settle() {
	await new Promise((resolve) => setTimeout(resolve, 150));
}

for (const mode of MODES) {
	test(`${mode}: the pointer moving onto an option makes it the one highlighted option and chooses nothing`, async () => {
		if (mode === 'CSR') await render(PointerList);
		else await renderSSR(PointerList);
		el(North).focus();

		await userEvent.hover(West);
		await expect.poll(async () => await focused()).toBe(el(West));
		expect(el(North).matches(':focus')).toBe(false);
		expect(el(West).getAttribute('aria-selected')).toBe('false');
		expect(el(Value).textContent).toBe('');
		expect(el(Calls).textContent).toBe('0');
		expect(el(Root).hasAttribute('ui-open')).toBe(true);
	});

	test(`${mode}: the pointer on an option nobody may choose highlights nothing`, async () => {
		if (mode === 'CSR') await render(PointerList);
		else await renderSSR(PointerList);

		await userEvent.hover(South);
		await expect.poll(async () => await focused()).toBe(el(South));
		await userEvent.hover(East);
		await expect.poll(async () => await focused()).toBe(el(PointerContent));
		expect(el(East).matches(':focus')).toBe(false);
	});

	// Four of the five libraries surveyed in research.md clear the highlight when the pointer leaves the options.
	test(`${mode}: the pointer leaving the options clears the highlight, and the keyboard walk starts again at the top`, async () => {
		if (mode === 'CSR') await render(PointerList);
		else await renderSSR(PointerList);

		await userEvent.hover(West);
		await expect.poll(async () => await focused()).toBe(el(West));
		await userEvent.hover(page.getByTestId('after'));
		await expect.poll(async () => await focused()).toBe(el(PointerContent));
		expect(document.querySelector('[role="option"]:focus')).toBe(null);

		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(async () => await focused()).toBe(el(North));
	});

	test(`${mode}: an arrow key after the pointer continues from the option the pointer highlighted`, async () => {
		if (mode === 'CSR') await render(PointerList);
		else await renderSSR(PointerList);
		el(North).focus();

		await userEvent.hover(South);
		await expect.poll(async () => await focused()).toBe(el(South));
		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(async () => await focused()).toBe(el(West));
	});

	test(`${mode}: the keyboard scrolling the list under a resting pointer keeps the keyboard's highlight`, async () => {
		if (mode === 'CSR') await render(PointerList);
		else await renderSSR(PointerList);

		await userEvent.hover(South);
		await expect.poll(async () => await focused()).toBe(el(South));
		await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
		await expect.poll(async () => await focused()).toBe(el(Valley));
		expect(el(PointerContent).scrollTop).toBeGreaterThan(0);
		await settle();
		expect(document.activeElement).toBe(el(Valley));
	});

	// A list scrolling under a still pointer is reported by WebKit as a move to the same place.
	test(`${mode}: a pointer event where the pointer already was does not move the highlight`, async () => {
		if (mode === 'CSR') await render(PointerList);
		else await renderSSR(PointerList);

		pointerMove(el(North), { clientX: 40, clientY: 40 });
		await expect.poll(async () => await focused()).toBe(el(North));
		pointerMove(el(West), { clientX: 40, clientY: 40 });
		await settle();
		expect(document.activeElement).toBe(el(North));
	});

	test(`${mode}: a finger on its way to a tap highlights nothing`, async () => {
		if (mode === 'CSR') await render(PointerList);
		else await renderSSR(PointerList);

		await userEvent.hover(North);
		await expect.poll(async () => await focused()).toBe(el(North));
		pointerMove(el(West), { pointerType: 'touch' });
		await settle();
		expect(document.activeElement).toBe(el(North));
	});
}
