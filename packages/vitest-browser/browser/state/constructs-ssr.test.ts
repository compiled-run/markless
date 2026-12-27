import { afterEach, expect, test, onTestFinished } from 'vitest';
import { cleanup, renderSSR } from '../../src/index.ts';
import ArmEvents from '../fixtures/arm-events.tsui';
import BranchComponent from '../fixtures/branch-component.tsui';
import ArmTryEvents from '../fixtures/arm-try-events.tsui';
import AsyncDetails from '../fixtures/async-details.tsui';
import AttachBehavior from '../fixtures/attach-behavior.tsui';
import DynamicTag from '../fixtures/dynamic-tag.tsui';
import ElementHandle from '../fixtures/element-handle.tsui';
import FragmentRoot from '../fixtures/fragment-root.tsui';
import FragmentBranch from '../fixtures/fragment-branch.tsui';
import ProjectedCard from '../fixtures/projected-card.tsui';
import Dashboard from '../fixtures/dashboard.tsui';
import InputEcho from '../fixtures/input-echo.tsui';
import OnlyIf from '../fixtures/only-if.tsui';
import RowsChoose from '../fixtures/rows-choose.tsui';
import RowsEmpty from '../fixtures/rows-empty.tsui';
import RowsIndex from '../fixtures/rows-index.tsui';
import ScopedStyle from '../fixtures/scoped-style.tsui';
import SpreadClass from '../fixtures/spread-class.tsui';
import SwitchArms from '../fixtures/switch-arms.tsui';
import SyncPolicyState from '../fixtures/sync-policy-state.tsui';

afterEach(() => cleanup());

function requireElement<T extends Element>(container: HTMLElement, selector: string): T {
	const element = container.querySelector<T>(selector);
	if (!element) throw new Error(`Expected "${selector}" in the server-rendered DOM.`);
	return element;
}

test('SSR: input and click events both resume and drive the state text binding', async () => {
	const screen = await renderSSR(InputEcho);
	const container = screen.container;

	expect(container.querySelector('[data-async-container]')).not.toBeNull();
	const input = requireElement<HTMLInputElement>(container, 'input[data-name]');
	const echo = requireElement<HTMLOutputElement>(container, 'output[data-echo]');
	expect(echo.textContent).toBe('start');

	input.value = 'typed';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	await expect.poll(() => echo.textContent).toBe('typed');

	requireElement<HTMLButtonElement>(container, 'button[data-reset]').click();
	await expect.poll(() => echo.textContent).toBe('reset');
});

test('SSR: graph-conditioned synchronous policy reads warm state on every action', async () => {
	const screen = await renderSSR(SyncPolicyState);
	const container = screen.container;
	const policyAction = requireElement<HTMLButtonElement>(container, 'button[data-policy-action]');
	const clicks = requireElement<HTMLOutputElement>(container, 'output[data-policy-clicks]');
	const policyState = requireElement<HTMLOutputElement>(container, 'output[data-policy-state]');
	const dispatchPolicyAction = () => {
		const event = new MouseEvent('click', { bubbles: true, cancelable: true });
		policyAction.dispatchEvent(event);
		return event;
	};

	const blockedEvent = dispatchPolicyAction();
	await expect.poll(() => clicks.textContent).toBe('1');
	expect(blockedEvent.defaultPrevented).toBe(true);

	requireElement<HTMLButtonElement>(container, 'button[data-allow-action]').click();
	await expect.poll(() => policyState.textContent).toBe('false');

	const allowedEvent = dispatchPolicyAction();
	await expect.poll(() => clicks.textContent).toBe('2');
	expect(allowedEvent.defaultPrevented).toBe(false);
});

test('SSR: spread attributes render and the conditional class flips after resume', async () => {
	const screen = await renderSSR(SpreadClass);
	const container = screen.container;
	const section = requireElement<HTMLElement>(container, 'section[data-kind="card"]');

	expect(section.getAttribute('id')).toBe('hero');
	expect(section.getAttribute('role')).toBe('note');
	expect(section.hasAttribute('hidden')).toBe(false);
	expect(section.getAttribute('title')).toBe('Final');

	const button = requireElement<HTMLButtonElement>(container, 'button[data-pick]');
	expect(button.className).toBe('chip plain');
	button.click();
	await expect.poll(() => button.className).toBe('chip picked');
});

test('SSR: @if without @else flips the empty alternate range round-trip', async () => {
	const screen = await renderSSR(OnlyIf);
	const container = screen.container;
	const toggle = requireElement<HTMLButtonElement>(container, 'button[data-toggle]');

	expect(container.querySelector('p.only')?.textContent).toBe('Shown');

	toggle.click();
	await expect.poll(() => container.querySelector('p.only')).toBeNull();

	toggle.click();
	await expect.poll(() => container.querySelector('p.only')?.textContent).toBe('Shown');
});

test('SSR: buttons inside @if arms resume from the taken and flipped-in arm', async () => {
	// S3a regression coverage: the SSR-taken arm's records materialize at
	// startup (they left every flat payload stream), and a flip rewires the
	// new arm's button through the branch armRecords.
	const screen = await renderSSR(ArmEvents);
	const container = screen.container;
	const note = requireElement<HTMLOutputElement>(container, 'output[data-note]');

	expect(note.textContent).toBe('none');
	requireElement<HTMLButtonElement>(container, 'button[data-open]').click();
	await expect.poll(() => note.textContent).toBe('from-open');

	requireElement<HTMLButtonElement>(container, 'button[data-toggle]').click();
	await expect.poll(() => container.querySelector('button[data-closed]')).not.toBeNull();
	requireElement<HTMLButtonElement>(container, 'button[data-closed]').click();
	await expect.poll(() => note.textContent).toBe('from-closed');
});

test('SSR: @switch with @default flips across all three arms after resume', async () => {
	const screen = await renderSSR(SwitchArms);
	const container = screen.container;

	expect(container.querySelector('p.arm-a')?.textContent).toBe('Alpha arm');

	requireElement<HTMLButtonElement>(container, 'button[data-to-beta]').click();
	await expect.poll(() => container.querySelector('p.arm-b')?.textContent).toBe('Beta arm');
	expect(container.querySelector('p.arm-a')).toBeNull();

	requireElement<HTMLButtonElement>(container, 'button[data-to-other]').click();
	await expect.poll(() => container.querySelector('p.arm-d')?.textContent).toBe('Default arm');
	expect(container.querySelector('p.arm-b')).toBeNull();

	requireElement<HTMLButtonElement>(container, 'button[data-to-alpha]').click();
	await expect.poll(() => container.querySelector('p.arm-a')?.textContent).toBe('Alpha arm');
	expect(container.querySelector('p.arm-d')).toBeNull();
});

test('SSR: keyed @for rows resume per-row locals from the clicked row', async () => {
	const screen = await renderSSR(RowsChoose);
	const container = screen.container;
	const rows = Array.from(container.querySelectorAll('article'));
	const chosen = requireElement<HTMLOutputElement>(container, 'output[data-chosen]');

	expect(rows.map((row) => row.querySelector('h2')?.textContent)).toEqual([
		'Alpha',
		'Beta',
		'Gamma',
	]);
	expect(chosen.textContent).toBe('none');

	const secondRowButton = rows[1]?.querySelector<HTMLButtonElement>('button');
	if (!secondRowButton) throw new Error('Expected a button in the second server-rendered row.');
	secondRowButton.click();
	await expect.poll(() => chosen.textContent).toBe('beta');

	const firstRowButton = rows[0]?.querySelector<HTMLButtonElement>('button');
	if (!firstRowButton) throw new Error('Expected a button in the first server-rendered row.');
	firstRowButton.click();
	await expect.poll(() => chosen.textContent).toBe('alpha');
});

test('SSR: keyed @for renders the @empty branch for an initially empty collection', async () => {
	const screen = await renderSSR(RowsEmpty);
	const container = screen.container;

	expect(container.querySelector('li.empty')?.textContent).toBe('No items yet');
	expect(container.querySelector('li.row')).toBeNull();
});

test('SSR: keyed @for with an index clause renders index text per row', async () => {
	// Index-reading repeats are gated ssrOnly by the compiler (no rowEvents are
	// shipped because reorder cannot rewrite index text yet); the server render
	// must still show correct per-row index text.
	const screen = await renderSSR(RowsIndex);
	const container = screen.container;
	const rows = Array.from(container.querySelectorAll('li'));

	expect(rows.map((row) => row.textContent)).toEqual(['0Alpha', '1Beta']);
});

test('SSR: async computed serves the resolved arm and revalidates on a write', async () => {
	// Spec-conformant expectation (Judge T010, replacing the earlier ledger
	// test that asserted @pending-first): v1 initial render AWAITS demanded
	// async nodes, so the server serves the resolved @try arm and the resumed
	// page starts zero runners. A dependency write revalidates: the runner
	// re-runs and the settle module replaces the range with the new value.
	const screen = await renderSSR(AsyncDetails);
	const container = screen.container;

	expect(container.querySelector('p.done')?.textContent).toBe('Hello Ada');
	expect(container.querySelector('p.pending')).toBeNull();

	const button = container.querySelector('button');
	expect(button?.textContent).toBe('Revalidate');
	(button as HTMLButtonElement).click();

	await expect.poll(() => container.querySelector('p.done')?.textContent).toBe('Hello Grace');
});

test('SSR: buttons inside @try fire on direct load (arm-relative records, D3)', async () => {
	// The dead-events-inside-arms bug class: in-arm records must resolve
	// relative to the boundary start anchor, so the SSR-taken @try arm's
	// button dispatches through its own event record on the first click.
	const screen = await renderSSR(ArmTryEvents);
	const container = screen.container;
	const saved = requireElement<HTMLOutputElement>(container, 'output[data-saved]');

	expect(container.querySelector('p.done')?.textContent).toBe('Q3 report');
	expect(saved.textContent).toBe('none');

	requireElement<HTMLButtonElement>(container, 'button[data-save]').click();
	await expect.poll(() => saved.textContent).toBe('saved:Q3 report');

	// Need 15's banked repro shape: a host inside an arm-scoped @if arm.
	// Its event record must resolve through the boundary's arm records, not a
	// page-absolute locator that assumes both @if arms rendered.
	requireElement<HTMLButtonElement>(container, 'button[data-share]').click();
	await expect.poll(() => saved.textContent).toBe('shared:Q3 report');
});

test('SSR: dynamic tag <{expr}> renders the computed element', async () => {
	const screen = await renderSSR(DynamicTag);
	const container = screen.container;
	const card = requireElement<HTMLElement>(container, 'section > .card');

	expect(card.tagName).toBe('ARTICLE');
	expect(card.textContent).toBe('Hi');
});

test('SSR: fragment-rooted component serves sibling roots and resumes events', async () => {
	const screen = await renderSSR(FragmentRoot);
	const container = screen.container;

	expect(container.querySelector('header')?.textContent).toBe('Site');
	const button = requireElement<HTMLButtonElement>(container, 'button[data-count]');
	expect(button.textContent).toBe('0');

	button.click();
	await expect.poll(() => button.textContent).toBe('1');
});

test('SSR: scoped <style> serves the mk-* scope class merged with author classes', async () => {
	const screen = await renderSSR(ScopedStyle);
	const container = screen.container;
	const section = requireElement<HTMLElement>(container, 'section.card');
	const heading = requireElement<HTMLHeadingElement>(container, 'h2.title');

	const scopeClass = Array.from(section.classList).find((name) => name.startsWith('mk-'));
	expect(scopeClass).toMatch(/^mk-[a-z0-9]+$/);
	expect(heading.classList.contains(scopeClass ?? '')).toBe(true);
	expect(container.querySelector('style')).toBeNull();
	// The served page carries no stylesheet for the scope (the SSR harness does
	// not load the emitted CSS asset), so the compiled sheet is asserted in
	// constructs-csr.test.ts and in the compiler suite instead.
});

test('SSR: attach={...} behavior activates from the first host interaction', async () => {
	// Resumed behaviors are trigger-activated (resume.ts
	// activateBehaviorsFromTrigger): the first dispatched event on the behavior
	// host must activate the attach function. The compiler emits no
	// visible-event record for behavior hosts, so no interaction means no
	// activation — this test asserts the shipped interaction trigger path.
	const screen = await renderSSR(AttachBehavior);
	const container = screen.container;
	const host = requireElement<HTMLParagraphElement>(container, 'p[data-host]');
	const taps = requireElement<HTMLOutputElement>(container, 'output[data-taps]');

	host.click();
	await expect.poll(() => taps.textContent).toBe('1');
	await expect.poll(() => host.getAttribute('data-behavior')).toBe('on');
});

test('SSR: el={...} element handle methods run inside a resumed event handler', async () => {
	const screen = await renderSSR(ElementHandle);
	const container = screen.container;
	const input = requireElement<HTMLInputElement>(container, 'input[data-box]');
	const status = requireElement<HTMLOutputElement>(container, 'output[data-status]');

	requireElement<HTMLButtonElement>(container, 'button[data-focus]').click();
	await expect.poll(() => status.textContent).toBe('focused');
	expect(document.activeElement).toBe(input);
});

test('SSR: fragment root with an @if child flips the branch range', async () => {
	const screen = await renderSSR(FragmentBranch);
	const container = screen.container;

	expect(container.querySelector('p.on')?.textContent).toBe('Shown');
	const button = container.querySelector('button');
	(button as HTMLButtonElement).click();
	await expect.poll(() => container.querySelector('p.off')?.textContent).toBe('Hidden');
	expect(container.querySelector('p.on')).toBeNull();
});

// GREEN as of dashboard-migration need 13 (2026-07-07): marklessSsrComposeView
// derives child positions from the final html (element opens before the child's
// rendered subtree), so projected child hosts get true dom-order locators — the
// caller-coordinate misindex this test ledgered is fixed.
test('SSR: static children projection renders inside the wrapping component', async () => {
	// The deferred misindex also surfaces as an ASYNC RuntimeResumeError after
	// the resumer script runs; contain it so the ledgered failure stays the
	// assertion below rather than an unhandled rejection failing the run.
	const swallowDeferredMisindex = (event: PromiseRejectionEvent) => {
		if (String(event.reason).includes('Resume locator')) event.preventDefault();
	};
	window.addEventListener('unhandledrejection', swallowDeferredMisindex);
	onTestFinished(() => window.removeEventListener('unhandledrejection', swallowDeferredMisindex));
	// KNOWN RED (deferred design, T012 Q2): children placement projects raw
	// HTML correctly since the S5 escape fix, but hosts inside projected
	// element children keep caller-coordinate locators while rendering inside
	// the child component — resume throws Mismatched resume locator. The
	// projection-metadata design (spec 01:163-166 names it, defines no shape)
	// is deferred; this test flips green when it lands.
	const screen = await renderSSR(ProjectedCard);
	const container = screen.container;

	// Spec 01: children place as an opaque template projection.
	const projected = container.querySelector('section.card p.projected');
	expect(projected?.textContent).toBe('Projected content');

	const button = container.querySelector('button');
	(button as HTMLButtonElement).click();
	await expect.poll(() => container.querySelector('output')?.textContent).toBe('clicked');
});

test('SSR: a child component @if driven by a parent prop resumes and flips', async () => {
	// The demo-app regression shape, server-rendered: the child branch record
	// must survive composition into the served payload so the resumed page can
	// flip it from the parent-graph write.
	const screen = await renderSSR(Dashboard);
	const container = screen.container;

	expect(container.querySelector('em.live')?.textContent).toBe('Live');
	const button = container.querySelector('button');
	(button as HTMLButtonElement).click();
	await expect.poll(() => container.querySelector('em.idle')?.textContent).toBe('Idle');

	(button as HTMLButtonElement).click();
	await expect.poll(() => container.querySelector('em.live')?.textContent).toBe('Live');
});

test('SSR: an @if that shows a component resumes, flips both ways, and keeps its siblings live', async () => {
	const screen = await renderSSR(BranchComponent);
	const container = screen.container;
	const button = requireElement<HTMLButtonElement>(container, 'button[data-arm]');
	const clicks = requireElement<HTMLOutputElement>(container, 'output[data-clicks]');

	expect(container.querySelector('em.badge')).toBeNull();

	button.click();
	await expect.poll(() => container.querySelector('em.badge')?.textContent).toBe('Armed');
	expect(clicks.textContent).toBe('1');

	button.click();
	await expect.poll(() => container.querySelector('em.badge')).toBeNull();
	expect(clicks.textContent).toBe('2');

	// The other direction: content the first render already showed goes away and
	// comes back, with the counter proving the sibling handler still dispatches.
	const dim = requireElement<HTMLButtonElement>(container, 'button[data-dim]');
	expect(container.querySelector('em.lamp')?.textContent).toBe('Lit');

	dim.click();
	await expect.poll(() => container.querySelector('em.lamp')).toBeNull();
	expect(clicks.textContent).toBe('3');

	dim.click();
	await expect.poll(() => container.querySelector('em.lamp')?.textContent).toBe('Lit');
	expect(clicks.textContent).toBe('4');
});
