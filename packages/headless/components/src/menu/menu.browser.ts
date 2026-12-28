import { render, renderSSR } from '@markless/vitest-browser';
import axe from 'axe-core';
import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, expect, test } from 'vitest';
import Basic from './scenarios/basic.tsui';
import CheckboxItems from './scenarios/checkbox-items.tsui';
import Context from './scenarios/context.tsui';
import ContextDisabled from './scenarios/context-disabled.tsui';
import ContextKeyboard from './scenarios/context-keyboard.tsui';
import Controlled from './scenarios/controlled.tsui';
import Deep from './scenarios/deep.tsui';
import Disabled from './scenarios/disabled.tsui';
import OwnIds from './scenarios/own-id.tsui';
import RadioItems from './scenarios/radio-items.tsui';
import SlowOpening from './scenarios/slow-opening.tsui';
import Submenu from './scenarios/submenu.tsui';
import { assistiveActivate } from '../../test-support/assistive-activation.ts';

// The SSR harness rewrites a literal `renderSSR` call site, so the mount cannot be
// passed by reference or hidden in a helper: each test branches on the mode instead.
const MODES = ['CSR', 'SSR'] as const;

// The rule set the accessibility rows hold this family to, the same one the
// cross-family conformance battery runs.
const AXE_TAGS = ['wcag2a', 'wcag21a'] as const;

// The gesture waits on the handler module's fetch on a served page, so the polls
// are given more than the one-second default.
const COLD_POLL = { timeout: 5000 };
// How long a row that expects NOTHING to arrive waits before saying so.
const QUIET_MS = 800;
// The family's own typeahead window, restated here so a row that waits one out says why.
const TYPEAHEAD_WINDOW = 750;

// The overlay behaviour keeps one module-level stack for the whole page, so a row
// that leaves a surface enlisted leaves the next row's dismissals going to it.
afterEach(async () => {
	for (let unwind = 0; unwind < 4; unwind++) {
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
});

function el<T extends Element = HTMLElement>(testid: string): T {
	const found = page.getByTestId(testid).element();
	if (!found) throw new Error(`Expected [data-testid="${testid}"] to be on the page.`);
	return found as unknown as T;
}

function text(testid: string): string {
	return el(testid).textContent ?? '';
}

function wait(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function press(target: Element) {
	target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
	target.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
	target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
}

/** A click with no click count, which is what Enter and Space on a button produce. */
function activate(target: Element) {
	target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
}

function keyOn(target: Element, key: string, extra: KeyboardEventInit = {}) {
	target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...extra }));
}

function hover(target: Element, from: Element | null = null) {
	target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, relatedTarget: from }));
}

let pointerSteps = 0;

/** A mouse moving over `target`, each call to a new place unless `init` names one: a person pointing always moves. */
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

function leave(target: Element, to: Element | null) {
	target.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: to }));
}

function expectHidden(content: Element, trigger: Element) {
	expect(content.hasAttribute('hidden')).toBe(true);
	expect(content.getAttribute('ui-closed')).toBe('');
	expect(content.hasAttribute('ui-open')).toBe(false);
	expect(trigger.getAttribute('aria-expanded')).toBe('false');
	expect(document.contains(content)).toBe(true);
}

function expectShowing(content: Element, trigger: Element) {
	expect(content.hasAttribute('hidden')).toBe(false);
	expect(content.getAttribute('ui-open')).toBe('');
	expect(trigger.getAttribute('aria-expanded')).toBe('true');
}

async function openByClick(triggerId = 'trigger', contentId = 'content') {
	press(el(triggerId));
	await expect.poll(() => el(contentId).hasAttribute('hidden'), COLD_POLL).toBe(false);
}

async function expectFocused(testid: string) {
	await expect.poll(() => document.activeElement, COLD_POLL).toBe(el(testid));
}

async function axeViolationIds(scope: Element): Promise<string[]> {
	const results = await axe.run(scope as HTMLElement, {
		runOnly: { type: 'tag', values: [...AXE_TAGS] },
		resultTypes: ['violations'],
	});
	return results.violations.map((violation) => violation.id);
}

async function expectNoAxeViolations(scope: Element, phase: string) {
	const results = await axe.run(scope as HTMLElement, {
		runOnly: { type: 'tag', values: [...AXE_TAGS] },
		resultTypes: ['violations'],
	});
	const reported = results.violations.map(
		(violation) =>
			`${violation.id} (${violation.impact ?? 'unknown impact'}): ${violation.help}\n` +
			violation.nodes.map((node) => `      ${node.html}`).join('\n'),
	);
	expect(reported, `axe ${AXE_TAGS.join('+')} violations while ${phase}`).toEqual([]);
}

async function expectNoViolation(scope: Element, phase: string) {
	expect(await axeViolationIds(scope), `axe ${AXE_TAGS.join('+')} while ${phase}`).toEqual([]);
}

type ContextProbe = {
	/** `defaultPrevented` read once per event on the way back out of the dispatch, which is what the browser itself checks. */
	readonly cancelledInDispatch: boolean[];
	readonly seen: Event[];
	readonly stop: () => void;
};

function watchContextmenu(): ContextProbe {
	const cancelledInDispatch: boolean[] = [];
	const seen: Event[] = [];
	const stash = (event: Event) => void seen.push(event);
	const readAtEnd = (event: Event) => void cancelledInDispatch.push(event.defaultPrevented);
	document.addEventListener('contextmenu', stash, true);
	window.addEventListener('contextmenu', readAtEnd, false);
	return {
		cancelledInDispatch,
		seen,
		stop: () => {
			document.removeEventListener('contextmenu', stash, true);
			window.removeEventListener('contextmenu', readAtEnd, false);
		},
	};
}

const rightClick = (testid: string) =>
	userEvent.click(page.getByTestId(testid), { button: 'right' });

for (const mode of MODES) {
	// ── The surface contract ─────────────────────────────────────────────────

	test(`${mode}: the trigger declares a collapsed menu it controls, and the surface is a named menu`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		const trigger = el('trigger');
		const content = el('content');
		expect(trigger.localName).toBe('button');
		expect(trigger.getAttribute('type')).toBe('button');
		expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
		expect(content.id).toBeTruthy();
		expect(trigger.getAttribute('aria-controls')).toBe(content.id);
		expect(content.getAttribute('role')).toBe('menu');
		expect(content.getAttribute('aria-labelledby')).toBe(trigger.id);
		expect(content.hasAttribute('overlay')).toBe(true);
		expect(content.hasAttribute('aria-modal')).toBe(false);
		expectHidden(content, trigger);
	});

	test(`${mode}: every item is a menuitem, and a consumer's separator stays the consumer's`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		for (const id of ['item-cut', 'item-copy', 'item-paste', 'item-delete']) {
			expect(el(id).getAttribute('role'), id).toBe('menuitem');
			expect(el(id).getAttribute('tabindex'), id).toBe('-1');
			expect(el(id).hasAttribute('aria-checked'), id).toBe(false);
		}
		expect(el('separator').getAttribute('role')).toBe('separator');
		// The mirror of navbar's rule: navigation links are that family's job, and a menu never renders one.
		expect(el('content').querySelector('a[role="menuitem"]')).toBe(null);
	});

	test(`${mode}: a root drops the props it destructured`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		const root = el('root');
		for (const attribute of [
			'open',
			'checked',
			'disabled',
			'loop',
			'radio',
			'delay',
			'closedelay',
		]) {
			expect(root.hasAttribute(attribute), attribute).toBe(false);
		}
	});

	// Placement is CSS, never a prop: each surface ships one default inside the
	// family's own layer, and any unlayered rule the consumer writes beats it with
	// no specificity fight.
	test(`${mode}: each surface takes its own default placement, and a consumer's rule wins`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		const content = el('content');
		const subContent = el('sub-content');
		// Chromium serialises the logical keywords back in block-then-inline order,
		// so these are `block-end span-inline-end` and `inline-end span-block-end`
		// as written in the parts' own stylesheets.
		expect(getComputedStyle(content).getPropertyValue('position-area')).toBe('end span-end');
		expect(getComputedStyle(subContent).getPropertyValue('position-area')).toBe('span-end end');

		const own = document.createElement('style');
		own.textContent = '[data-testid="content"] { position-area: block-start span-inline-end; }';
		document.head.appendChild(own);
		try {
			expect(getComputedStyle(content).getPropertyValue('position-area')).toBe('start span-end');
		} finally {
			own.remove();
		}
	});

	// ── Opening and closing by every route ───────────────────────────────────

	test(`${mode}: a click opens the menu and the next click closes it`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		expectShowing(el('content'), el('trigger'));

		press(el('trigger'));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		expectHidden(el('content'), el('trigger'));
	});

	test(`${mode}: a keyboard activation opens the menu focusing its first item`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		el('trigger').focus();
		activate(el('trigger'));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-cut');
	});

	test(`${mode}: a screen reader's activation opens the menu focusing its first item`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		el('trigger').focus();
		assistiveActivate(el('trigger'));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-cut');
	});

	test(`${mode}: a pointer click opens the menu with focus inside it`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await userEvent.click(el('trigger'));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-cut');
	});

	test(`${mode}: ArrowDown opens on the first item and ArrowUp on the last`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		// The gesture that WAKES a served page cannot also be measured for where it
		// left focus: the handler runs after the demand load, and the focus it asks
		// for inside that first dispatch is refused and not replayed. One warm
		// open/close first, so what this row measures is the family's rule.
		await openByClick();
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);

		el('trigger').focus();
		keyOn(el('trigger'), 'ArrowDown');
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-cut');

		keyOn(el('item-cut'), 'Escape');
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);

		el('trigger').focus();
		keyOn(el('trigger'), 'ArrowUp');
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-delete');
	});

	// ── The walk ─────────────────────────────────────────────────────────────

	test(`${mode}: the arrows walk the items and wrap at both ends`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		el('item-cut').focus();

		keyOn(el('item-cut'), 'ArrowDown');
		await expectFocused('item-copy');
		keyOn(el('item-copy'), 'ArrowUp');
		await expectFocused('item-cut');
		// A menu wraps where a listbox stops: the deliberate divergence from select.
		keyOn(el('item-cut'), 'ArrowUp');
		await expectFocused('item-delete');
		keyOn(el('item-delete'), 'ArrowDown');
		await expectFocused('item-cut');
	});

	test(`${mode}: Home and End jump to the ends`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		el('item-copy').focus();
		keyOn(el('item-copy'), 'End');
		await expectFocused('item-delete');
		keyOn(el('item-delete'), 'Home');
		await expectFocused('item-cut');
	});

	test(`${mode}: typeahead moves to the item whose own words start with what was typed`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		el('item-cut').focus();
		keyOn(el('item-cut'), 'p');
		await expectFocused('item-paste');
		// A second character inside the window EXTENDS the buffer - "pd" matches nothing, so nothing moves.
		keyOn(el('item-paste'), 'd');
		await wait(120);
		expect(document.activeElement).toBe(el('item-paste'));
		// Past the window the buffer is a fresh one.
		await wait(TYPEAHEAD_WINDOW);
		keyOn(el('item-paste'), 'd');
		await expectFocused('item-delete');
	});

	test(`${mode}: a disabled item is a destination the arrows land on and refuses activation`, async () => {
		if (mode === 'CSR') await render(Disabled);
		else await renderSSR(Disabled);

		await openByClick();
		expect(el('item-paste').getAttribute('aria-disabled')).toBe('true');
		el('item-cut').focus();
		keyOn(el('item-cut'), 'ArrowDown');
		await expectFocused('item-paste');

		press(el('item-paste'));
		await wait(60);
		expect(text('calls')).toBe('0');
		expect(el('content').hasAttribute('hidden')).toBe(false);
	});

	test(`${mode}: a pointer moving over an item focuses it, and never a disabled one`, async () => {
		if (mode === 'CSR') await render(Disabled);
		else await renderSSR(Disabled);

		await openByClick();
		el('item-cut').focus();
		el('item-undo').dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		await expectFocused('item-undo');

		el('item-paste').dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		await wait(QUIET_MS / 4);
		expect(document.activeElement).toBe(el('item-undo'));
	});

	// A menu scrolling under a still pointer is reported by WebKit as a move to the same place.
	test(`${mode}: a pointer event where the pointer already was, or a finger on its way to a tap, moves no focus`, async () => {
		if (mode === 'CSR') await render(Disabled);
		else await renderSSR(Disabled);

		await openByClick();
		pointerMove(el('item-cut'), { clientX: 40, clientY: 40 });
		await expectFocused('item-cut');

		pointerMove(el('item-undo'), { clientX: 40, clientY: 40 });
		pointerMove(el('item-undo'), { pointerType: 'touch' });
		await wait(QUIET_MS / 4);
		expect(document.activeElement).toBe(el('item-cut'));
	});

	test(`${mode}: a disabled menu does not open`, async () => {
		if (mode === 'CSR') await render(Disabled);
		else await renderSSR(Disabled);

		expect(el('locked-root').getAttribute('ui-disabled')).toBe('');
		expect(el<HTMLButtonElement>('locked-trigger').disabled).toBe(true);
		press(el('locked-trigger'));
		await wait(80);
		expect(el('locked-content').hasAttribute('hidden')).toBe(true);
	});

	// ── Activation ───────────────────────────────────────────────────────────

	test(`${mode}: activating a command reports its value, closes the menu and hands focus back`, async () => {
		if (mode === 'CSR') await render(Controlled);
		else await renderSSR(Controlled);

		await openByClick();
		await expect.poll(() => text('opens'), COLD_POLL).toBe('1');
		expect(text('open')).toBe('true');

		press(el('item-copy'));
		await expect.poll(() => text('last'), COLD_POLL).toBe('copy');
		expect(text('calls')).toBe('1');
		await expect.poll(() => el('content').hasAttribute('hidden')).toBe(true);
		expect(text('open')).toBe('false');
		await expectFocused('trigger');
	});

	test(`${mode}: Enter on an item activates it through the item's own rule`, async () => {
		if (mode === 'CSR') await render(Controlled);
		else await renderSSR(Controlled);

		await openByClick();
		el('item-cut').focus();
		keyOn(el('item-cut'), 'Enter');
		await expect.poll(() => text('last'), COLD_POLL).toBe('cut');
		await expect.poll(() => el('content').hasAttribute('hidden')).toBe(true);
	});

	// ── Selection items ──────────────────────────────────────────────────────

	test(`${mode}: a checked item is a menuitemcheckbox, and its checked state is served with it`, async () => {
		if (mode === 'CSR') await render(CheckboxItems);
		else await renderSSR(CheckboxItems);

		expect(el('item-wrap').getAttribute('role')).toBe('menuitemcheckbox');
		expect(el('item-minimap').getAttribute('role')).toBe('menuitemcheckbox');
		expect(el('item-reload').getAttribute('role')).toBe('menuitem');
		expect(el('item-wrap').getAttribute('aria-checked')).toBe('true');
		expect(el('item-minimap').getAttribute('aria-checked')).toBe('false');
		expect(el('item-wrap').getAttribute('ui-checked')).toBe('');
		expect(el('item-reload').hasAttribute('aria-checked')).toBe(false);
	});

	test(`${mode}: Space toggles a checkbox item and leaves the menu up`, async () => {
		if (mode === 'CSR') await render(CheckboxItems);
		else await renderSSR(CheckboxItems);

		await openByClick();
		el('item-minimap').focus();
		keyOn(el('item-minimap'), ' ');
		await expect
			.poll(() => el('item-minimap').getAttribute('aria-checked'), COLD_POLL)
			.toBe('true');
		expect(el('content').hasAttribute('hidden')).toBe(false);
		expect(text('last')).toBe('minimap');

		keyOn(el('item-minimap'), ' ');
		await expect.poll(() => el('item-minimap').getAttribute('aria-checked')).toBe('false');
		expect(el('content').hasAttribute('hidden')).toBe(false);
	});

	test(`${mode}: a radio menu holds one checked value and swaps it`, async () => {
		if (mode === 'CSR') await render(RadioItems);
		else await renderSSR(RadioItems);

		for (const id of ['item-name', 'item-date', 'item-size']) {
			expect(el(id).getAttribute('role'), id).toBe('menuitemradio');
		}
		expect(el('item-name').getAttribute('aria-checked')).toBe('true');
		expect(el('group').getAttribute('role')).toBe('group');

		await openByClick();
		press(el('item-size'));
		await expect
			.poll(() => el('item-size').getAttribute('aria-checked'), COLD_POLL)
			.toBe('true');
		expect(el('item-name').getAttribute('aria-checked')).toBe('false');
		expect(text('last')).toBe('size');
		// A selection item leaves the menu up, so the next choice needs no re-open.
		expect(el('content').hasAttribute('hidden')).toBe(false);
	});

	// ── Submenus ─────────────────────────────────────────────────────────────

	test(`${mode}: a nesting item is a menuitem that declares the submenu it holds, and the submenu is named by it`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		const opener = el('sub-item');
		// role="menuitem" AND aria-haspopup: the item is still a command of the surface above it.
		expect(opener.getAttribute('role')).toBe('menuitem');
		expect(opener.getAttribute('aria-haspopup')).toBe('menu');
		expect(opener.getAttribute('aria-expanded')).toBe('false');
		expect(opener.getAttribute('aria-controls')).toBe(el('sub-content').id);
		expect(el('sub-content').getAttribute('role')).toBe('menu');
		expect(el('sub-content').getAttribute('aria-labelledby')).toBe(opener.id);
		expect(el('sub-content').hasAttribute('overlay')).toBe(true);
		// One root: the submenu is inside the item, which is inside the one menu.content.
		expect(el('content').contains(el('sub-item'))).toBe(true);
		expect(el('sub-item').contains(el('sub-content'))).toBe(true);
		expectHidden(el('sub-content'), opener);
	});

	test(`${mode}: a plain item declares no popup and no expanded state`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		for (const id of ['item-new', 'item-print']) {
			expect(el(id).hasAttribute('aria-haspopup'), id).toBe(false);
			expect(el(id).hasAttribute('aria-expanded'), id).toBe(false);
		}
	});

	test(`${mode}: the arrow walk crosses the nesting item without entering it`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('item-new').focus();
		keyOn(el('item-new'), 'ArrowDown');
		await expectFocused('sub-item');
		keyOn(el('sub-item'), 'ArrowDown');
		await expectFocused('item-print');
		expect(el('sub-content').hasAttribute('hidden')).toBe(true);
	});

	test(`${mode}: ArrowRight opens the submenu on its first item and ArrowLeft closes it back onto the item`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'ArrowRight');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		expect(el('sub-item').getAttribute('aria-expanded')).toBe('true');
		await expectFocused('sub-email');

		keyOn(el('sub-email'), 'ArrowLeft');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		await expectFocused('sub-item');
		// Only the submenu went: the surface above it is the one holding the item.
		expect(el('content').hasAttribute('hidden')).toBe(false);
	});

	test(`${mode}: a submenu opens beside its own item, not beside the trigger`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'ArrowRight');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		const item = el('sub-item').getBoundingClientRect();
		const surface = el('sub-content').getBoundingClientRect();
		expect(Math.abs(surface.top - item.top)).toBeLessThan(2);
		expect(Math.abs(surface.left - item.right)).toBeLessThan(2);
	});

	test(`${mode}: a pick made before the hover delay is over leaves nothing to open later`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		// One slow round first, so the quick one is not waiting for code.
		await openByClick();
		press(el('sub-item'));
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		press(el('sub-email'));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		await wait(QUIET_MS);

		await openByClick();
		el('sub-item').focus();
		el('sub-item').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
		press(el('sub-item'));
		await Promise.resolve();
		press(el('sub-email'));
		await wait(QUIET_MS);
		expect(el('content').hasAttribute('hidden')).toBe(true);
		expect(el('sub-content').hasAttribute('hidden')).toBe(true);

		press(el('trigger'));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
	});

	test(`${mode}: a screen reader's activation of a nesting item opens its submenu on the first item`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		assistiveActivate(el('sub-item'));
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('sub-email');
	});

	test(`${mode}: a submenu opened the moment the menu shows keeps the focus and stays open`, async () => {
		if (mode === 'CSR') await render(SlowOpening);
		else await renderSSR(SlowOpening);

		const pressed = new Promise<void>((resolve) => {
			const shown = new MutationObserver(() => {
				if (el('content').hasAttribute('hidden')) return;
				shown.disconnect();
				el('sub-item').focus();
				press(el('sub-item'));
				resolve();
			});
			shown.observe(el('content'), { attributes: true, attributeFilter: ['hidden'] });
		});
		press(el('trigger'));
		await pressed;
		await expectFocused('sub-email');
		await wait(QUIET_MS / 4);
		expect(el('sub-content').hasAttribute('hidden')).toBe(false);
		expect(document.activeElement).toBe(el('sub-email'));
	});

	test(`${mode}: Enter on a nesting item opens its submenu rather than activating it`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'Enter');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		expect(text('last')).toBe('');
		expect(el('content').hasAttribute('hidden')).toBe(false);
	});

	test(`${mode}: the submenu walks its own items and the surface above it does not move`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'ArrowRight');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('sub-email');

		keyOn(el('sub-email'), 'ArrowDown');
		await expectFocused('sub-link');
		// Two items in this surface, so the wrap lands back on the first rather than on an item of the menu above.
		keyOn(el('sub-link'), 'ArrowDown');
		await expectFocused('sub-email');
		keyOn(el('sub-email'), 'End');
		await expectFocused('sub-link');
	});

	test(`${mode}: typeahead in a submenu matches only that submenu's items`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'ArrowRight');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('sub-email');
		// "p" is Print in the surface above; inside the submenu it matches nothing and nothing moves.
		keyOn(el('sub-email'), 'p');
		await wait(120);
		expect(document.activeElement).toBe(el('sub-email'));
		await wait(TYPEAHEAD_WINDOW);
		keyOn(el('sub-email'), 'c');
		await expectFocused('sub-link');
	});

	test(`${mode}: a resting pointer opens the submenu and leaving the item closes it`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		hover(el('sub-item'), el('item-new'));
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);

		leave(el('sub-item'), el('item-print'));
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(true);
	});

	test(`${mode}: a pointer crossing from the item into its own submenu never closes it`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		hover(el('sub-item'), el('item-new'));
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);

		// The submenu is written INSIDE the item, so this crossing is not a leave at all.
		leave(el('sub-item'), el('sub-email'));
		await wait(QUIET_MS / 4);
		expect(el('sub-content').hasAttribute('hidden')).toBe(false);
	});

	test(`${mode}: activating a submenu item reports to the one root and closes the whole chain`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'ArrowRight');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);

		press(el('sub-link'));
		// One onChange, the root's: the submenu has no callback of its own.
		await expect.poll(() => text('last'), COLD_POLL).toBe('link');
		await expect.poll(() => el('sub-content').hasAttribute('hidden')).toBe(true);
		await expect.poll(() => el('content').hasAttribute('hidden')).toBe(true);
		await expectFocused('trigger');
	});

	test(`${mode}: Escape closes the submenu and leaves the menu above it open`, async () => {
		if (mode === 'CSR') await render(Submenu);
		else await renderSSR(Submenu);

		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'ArrowRight');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		expect(el('content').hasAttribute('hidden')).toBe(false);
		await expectFocused('sub-item');
	});

	// ── Three levels ─────────────────────────────────────────────────────────

	test(`${mode}: three levels are the same two parts, each nesting item declaring its own surface`, async () => {
		if (mode === 'CSR') await render(Deep);
		else await renderSSR(Deep);

		for (const [item, surface] of [
			['level-1', 'content-1'],
			['level-2', 'content-2'],
		] as const) {
			expect(el(item).getAttribute('role'), item).toBe('menuitem');
			expect(el(item).getAttribute('aria-haspopup'), item).toBe('menu');
			expect(el(item).getAttribute('aria-controls'), item).toBe(el(surface).id);
			expect(el(surface).getAttribute('aria-labelledby'), surface).toBe(el(item).id);
			expect(el(surface).getAttribute('role'), surface).toBe('menu');
		}
		// Each level's ids are its own: a token shared between two item instances would collapse them.
		expect(el('level-1').id).not.toBe(el('level-2').id);
		expect(el('content-1').id).not.toBe(el('content-2').id);
		expect(el('content-1').contains(el('level-2'))).toBe(true);
	});

	test(`${mode}: ArrowRight walks three levels in and ArrowLeft walks back out one at a time`, async () => {
		if (mode === 'CSR') await render(Deep);
		else await renderSSR(Deep);

		await openByClick();
		el('level-1').focus();
		keyOn(el('level-1'), 'ArrowRight');
		await expect.poll(() => el('content-1').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-email');

		keyOn(el('item-email'), 'ArrowDown');
		await expectFocused('level-2');
		keyOn(el('level-2'), 'ArrowRight');
		await expect.poll(() => el('content-2').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-mastodon');
		expect(el('level-2').getAttribute('aria-expanded')).toBe('true');
		expect(el('level-1').getAttribute('aria-expanded')).toBe('true');

		keyOn(el('item-mastodon'), 'ArrowLeft');
		await expect.poll(() => el('content-2').hasAttribute('hidden'), COLD_POLL).toBe(true);
		await expectFocused('level-2');
		// Only the deepest went.
		expect(el('content-1').hasAttribute('hidden')).toBe(false);

		keyOn(el('level-2'), 'ArrowLeft');
		await expect.poll(() => el('content-1').hasAttribute('hidden'), COLD_POLL).toBe(true);
		await expectFocused('level-1');
		expect(el('content').hasAttribute('hidden')).toBe(false);
	});

	test(`${mode}: the deepest surface owns its own walk, and no surface above it moves`, async () => {
		if (mode === 'CSR') await render(Deep);
		else await renderSSR(Deep);

		await openByClick();
		el('level-1').focus();
		keyOn(el('level-1'), 'ArrowRight');
		await expect.poll(() => el('content-1').hasAttribute('hidden'), COLD_POLL).toBe(false);
		keyOn(el('item-email'), 'ArrowDown');
		await expectFocused('level-2');
		keyOn(el('level-2'), 'ArrowRight');
		await expect.poll(() => el('content-2').hasAttribute('hidden'), COLD_POLL).toBe(false);

		keyOn(el('item-mastodon'), 'ArrowDown');
		await expectFocused('item-bluesky');
		// Home in the deepest surface reaches its own first item, not the menu's.
		keyOn(el('item-bluesky'), 'Home');
		await expectFocused('item-mastodon');
	});

	test(`${mode}: activating at the deepest level reports to the one root and takes all three levels down`, async () => {
		if (mode === 'CSR') await render(Deep);
		else await renderSSR(Deep);

		await openByClick();
		el('level-1').focus();
		keyOn(el('level-1'), 'ArrowRight');
		await expect.poll(() => el('content-1').hasAttribute('hidden'), COLD_POLL).toBe(false);
		keyOn(el('item-email'), 'ArrowDown');
		await expectFocused('level-2');
		keyOn(el('level-2'), 'ArrowRight');
		await expect.poll(() => el('content-2').hasAttribute('hidden'), COLD_POLL).toBe(false);

		press(el('item-bluesky'));
		await expect.poll(() => text('last'), COLD_POLL).toBe('bluesky');
		await expect.poll(() => el('content-2').hasAttribute('hidden')).toBe(true);
		await expect.poll(() => el('content-1').hasAttribute('hidden')).toBe(true);
		await expect.poll(() => el('content').hasAttribute('hidden')).toBe(true);
		await expectFocused('trigger');
	});

	test(`${mode}: Escape steps out one level at a time`, async () => {
		if (mode === 'CSR') await render(Deep);
		else await renderSSR(Deep);

		await openByClick();
		el('level-1').focus();
		keyOn(el('level-1'), 'ArrowRight');
		await expect.poll(() => el('content-1').hasAttribute('hidden'), COLD_POLL).toBe(false);
		keyOn(el('item-email'), 'ArrowDown');
		await expectFocused('level-2');
		keyOn(el('level-2'), 'ArrowRight');
		await expect.poll(() => el('content-2').hasAttribute('hidden'), COLD_POLL).toBe(false);

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content-2').hasAttribute('hidden'), COLD_POLL).toBe(true);
		expect(el('content-1').hasAttribute('hidden')).toBe(false);
		await expectFocused('level-2');

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content-1').hasAttribute('hidden'), COLD_POLL).toBe(true);
		expect(el('content').hasAttribute('hidden')).toBe(false);
		await expectFocused('level-1');
	});

	// ── Dismissal ────────────────────────────────────────────────────────────

	test(`${mode}: Escape closes the menu and hands focus back to the trigger`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		el('item-cut').focus();
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		await expectFocused('trigger');
	});

	test(`${mode}: a press outside closes the menu and moves no focus`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		el('background').focus();
		el('background').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		expect(document.activeElement).toBe(el('background'));
	});

	test(`${mode}: Tab closes the menu and keeps its native move`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		el('item-cut').focus();
		const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		el('item-cut').dispatchEvent(tab);
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		expect(tab.defaultPrevented).toBe(false);
	});

	test(`${mode}: a wheel over the page does not dismiss the menu`, async () => {
		if (mode === 'CSR') await render(Basic);
		else await renderSSR(Basic);

		await openByClick();
		el('content').dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 40 }));
		await wait(QUIET_MS / 4);
		expect(el('content').hasAttribute('hidden')).toBe(false);
	});

	// ── The context menu ─────────────────────────────────────────────────────

	test(`${mode}: the context area carries no ARIA of its own`, async () => {
		if (mode === 'CSR') await render(Context);
		else await renderSSR(Context);

		const area = el('area');
		for (const attribute of ['role', 'aria-haspopup', 'aria-expanded', 'aria-controls']) {
			expect(area.hasAttribute(attribute), attribute).toBe(false);
		}
		expect(area.getAttribute('ui-closed')).toBe('');
		expect(el('content').getAttribute('aria-label')).toBe('Row actions');
		expect(el('content').hasAttribute('aria-labelledby')).toBe(false);
	});

	test(`${mode}: the first right-click opens our menu at the pointer and the browser's own is cancelled inside the dispatch`, async () => {
		const probe = watchContextmenu();
		try {
			if (mode === 'CSR') await render(Context);
			else await renderSSR(Context);

			await rightClick('area-text');
			await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
			expect(probe.cancelledInDispatch).toEqual([true]);

			const placed = el('content').getBoundingClientRect();
			const from = el('area-text').getBoundingClientRect();
			expect(el('content').getAttribute('style')).toContain('--x:');
			expect(placed.left).toBeGreaterThanOrEqual(from.left - 1);
			expect(placed.top).toBeGreaterThanOrEqual(from.top - 1);
		} finally {
			probe.stop();
		}
	});

	test(`${mode}: a disabled context area leaves the browser's own menu alone`, async () => {
		const probe = watchContextmenu();
		try {
			if (mode === 'CSR') await render(ContextDisabled);
			else await renderSSR(ContextDisabled);

			await rightClick('locked-area-text');
			await expect.poll(() => probe.cancelledInDispatch.length, COLD_POLL).toBe(1);
			expect(probe.cancelledInDispatch).toEqual([false]);
			await wait(QUIET_MS / 4);
			expect(el('locked-content').hasAttribute('hidden')).toBe(true);
		} finally {
			probe.stop();
		}
	});

	test(`${mode}: a right-click inside the open menu is cancelled too`, async () => {
		const probe = watchContextmenu();
		try {
			if (mode === 'CSR') await render(Context);
			else await renderSSR(Context);

			await rightClick('area-text');
			await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
			await rightClick('item-open');
			await expect.poll(() => probe.cancelledInDispatch.length, COLD_POLL).toBe(2);
			expect(probe.cancelledInDispatch).toEqual([true, true]);
		} finally {
			probe.stop();
		}
	});

	test(`${mode}: activating a context item reports it and closes the menu`, async () => {
		if (mode === 'CSR') await render(Context);
		else await renderSSR(Context);

		await rightClick('area-text');
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		press(el('item-rename'));
		await expect.poll(() => text('last'), COLD_POLL).toBe('rename');
		await expect.poll(() => el('content').hasAttribute('hidden')).toBe(true);
	});

	test(`${mode}: Shift+F10 on a focused row opens the menu at that row's box`, async () => {
		if (mode === 'CSR') await render(ContextKeyboard);
		else await renderSSR(ContextKeyboard);

		el('row').focus();
		keyOn(el('row'), 'F10', { shiftKey: true });
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);

		const box = el('row').getBoundingClientRect();
		const style = el('content').getAttribute('style') ?? '';
		expect(style).toContain(`--x: ${box.left + box.width / 2}px`);
		expect(style).toContain(`--y: ${box.top + box.height / 2}px`);
		await expectFocused('item-open');
	});

	test(`${mode}: the ContextMenu key opens the menu, and Escape hands focus back to the row`, async () => {
		if (mode === 'CSR') await render(ContextKeyboard);
		else await renderSSR(ContextKeyboard);

		// The gesture that WAKES a served page cannot also be measured for where it
		// left focus: the handler runs after the demand load, and the focus it asks
		// for inside that first dispatch is refused and not replayed. One warm
		// open/close first, so what this row measures is the family's rule.
		el('row').focus();
		keyOn(el('row'), 'ContextMenu');
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);

		el('row').focus();
		keyOn(el('row'), 'ContextMenu');
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectFocused('item-open');

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);
		await expectFocused('row');
	});

	test(`${mode}: a touch resting on the area opens the menu, and a drifting one does not`, async () => {
		if (mode === 'CSR') await render(Context);
		else await renderSSR(Context);

		const area = el('area-text');
		area.dispatchEvent(
			new PointerEvent('pointerdown', {
				bubbles: true,
				pointerType: 'touch',
				clientX: 40,
				clientY: 40,
			}),
		);
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(true);

		area.dispatchEvent(
			new PointerEvent('pointerdown', {
				bubbles: true,
				pointerType: 'touch',
				clientX: 40,
				clientY: 40,
			}),
		);
		area.dispatchEvent(
			new PointerEvent('pointermove', {
				bubbles: true,
				pointerType: 'touch',
				clientX: 90,
				clientY: 90,
			}),
		);
		await wait(QUIET_MS);
		expect(el('content').hasAttribute('hidden')).toBe(true);
	});

	test(`${mode}: a menu opened at the window's far corner turns back over the pointer instead of running past it`, async () => {
		if (mode === 'CSR') await render(Context);
		else await renderSSR(Context);
		const { clientWidth, clientHeight } = document.documentElement;
		const at = { clientX: clientWidth - 5, clientY: clientHeight - 5 };
		el('area-text').dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true, ...at }),
		);
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		const box = el('content').getBoundingClientRect();
		expect({ right: Math.round(box.right), bottom: Math.round(box.bottom) }).toEqual({
			right: at.clientX,
			bottom: at.clientY,
		});
		expect(box.left).toBeGreaterThanOrEqual(0);
		expect(box.top).toBeGreaterThanOrEqual(0);
	});

	// ── The accessibility bar ────────────────────────────────────────────────

	test(`${mode}: axe finds no wcag2a/wcag21a violation on a closed and an open menu`, async () => {
		const screen = mode === 'CSR' ? await render(Basic) : await renderSSR(Basic);
		await expectNoAxeViolations(screen.container as Element, 'closed');
		await openByClick();
		await expectNoAxeViolations(screen.container as Element, 'open');
	});

	test(`${mode}: axe finds no violation on an open checkbox menu`, async () => {
		const screen =
			mode === 'CSR' ? await render(CheckboxItems) : await renderSSR(CheckboxItems);
		await openByClick();
		await expectNoAxeViolations(screen.container as Element, 'checkbox items open');
	});

	test(`${mode}: axe finds no violation on an open radio menu`, async () => {
		const screen = mode === 'CSR' ? await render(RadioItems) : await renderSSR(RadioItems);
		await openByClick();
		await expectNoAxeViolations(screen.container as Element, 'radio items open');
	});

	test(`${mode}: axe finds no violation on an open submenu`, async () => {
		const screen = mode === 'CSR' ? await render(Submenu) : await renderSSR(Submenu);
		await openByClick();
		el('sub-item').focus();
		keyOn(el('sub-item'), 'ArrowRight');
		await expect.poll(() => el('sub-content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectNoViolation(screen.container as Element, 'submenu open');
	});

	test(`${mode}: axe finds no violation with all three levels open`, async () => {
		const screen = mode === 'CSR' ? await render(Deep) : await renderSSR(Deep);
		await openByClick();
		el('level-1').focus();
		keyOn(el('level-1'), 'ArrowRight');
		await expect.poll(() => el('content-1').hasAttribute('hidden'), COLD_POLL).toBe(false);
		el('level-2').focus();
		keyOn(el('level-2'), 'ArrowRight');
		await expect.poll(() => el('content-2').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectNoViolation(screen.container as Element, 'three levels open');
	});

	test(`${mode}: axe finds no violation on an open context menu`, async () => {
		const screen = mode === 'CSR' ? await render(Context) : await renderSSR(Context);
		await rightClick('area-text');
		await expect.poll(() => el('content').hasAttribute('hidden'), COLD_POLL).toBe(false);
		await expectNoAxeViolations(screen.container as Element, 'context menu open');
	});
}

// ── Resume parity ──────────────────────────────────────────────────────────

test('SSR: the served HTML already carries the roles, the wiring and the hidden surface', async () => {
	const screen = await renderSSR(Basic);
	const served = screen.container.innerHTML;
	expect(served).toContain('role="menu"');
	expect(served).toContain('role="menuitem"');
	expect(served).toContain('aria-haspopup="menu"');
	expect(served).toContain('overlay');
	expect(served).toContain('hidden');
	expect(el('content').getAttribute('aria-labelledby')).toBe(el('trigger').id);
});

test('SSR: a pending long-press timer does not throw when the page goes', async () => {
	await renderSSR(Context);
	el('area-text').dispatchEvent(
		new PointerEvent('pointerdown', {
			bubbles: true,
			pointerType: 'touch',
			clientX: 10,
			clientY: 10,
		}),
	);
	await wait(20);
	el('root').remove();
	await wait(700);
});

// A panel files its items' elements once more, which must not put back the ids Markless makes.
for (const mode of MODES) {
	test(`${mode}: nested items and panels name each other by the ids their author gave`, async () => {
		if (mode === 'CSR') await render(OwnIds);
		else await renderSSR(OwnIds);

		const names = (id: string, attribute: string) => document.getElementById(id)?.getAttribute(attribute);
		expect(names('recent', 'aria-controls')).toBe('recent-panel');
		expect(names('recent-panel', 'aria-labelledby')).toBe('recent');
		expect(names('archive', 'aria-controls')).toBe('archive-panel');
		expect(names('archive-panel', 'aria-labelledby')).toBe('archive');
		expect(names('panel', 'aria-labelledby')).toBe('open');
	});
}
