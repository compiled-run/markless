import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, beforeEach, expect, test } from 'vitest';
import BesidePage from './beside-page.tsrx';
import InsidePage from './inside-page.tsrx';
import NestedPage from './nested-page.tsrx';
import OutsidePage from './outside-page.tsrx';
import RowsPage from './rows-page.tsrx';
import SiblingsPage from './siblings-page.tsrx';

// A handler that reads a SINGULAR element() handle of a subtree-scoped family
// must reach the element of the instance the handler is running in, however many
// other instances of that family the page carries.
afterEach(() => cleanup());

const AMBIGUOUS = 'MARKLESS_ELEMENT_HANDLE_INSTANCE_AMBIGUOUS';

// A resume refusal that runs off a handler lands on the window, and every page
// here is supposed to resolve the read or to catch the refusal. Anything this
// collects escaped a handler, which is a defect rather than a passing row.
const escaped: string[] = [];

beforeEach(() => {
	escaped.length = 0;
	const note = (reason: unknown) => {
		const code = (reason as { readonly code?: string } | null)?.code;
		if (typeof code !== 'string') return false;
		escaped.push(code);
		return true;
	};
	const onRejection = (event: PromiseRejectionEvent) => {
		if (note(event.reason)) event.preventDefault();
	};
	const onError = (event: ErrorEvent) => {
		if (note(event.error)) event.preventDefault();
	};
	window.addEventListener('unhandledrejection', onRejection);
	window.addEventListener('error', onError);
	return () => {
		window.removeEventListener('unhandledrejection', onRejection);
		window.removeEventListener('error', onError);
	};
});

function contents(container: ParentNode, expected: number) {
	const found = [...container.querySelectorAll<HTMLElement>('[data-level-content]')];
	if (found.length !== expected)
		throw new Error(`Expected ${expected} level contents, saw ${found.length}.`);
	return found;
}

async function expectOwnElementAtEveryDepth(container: ParentNode) {
	const levels = contents(container, 3);

	levels[2]!.click();
	await expect.poll(() => levels[2]!.getAttribute('data-clicked')).toBe('1');
	expect(levels[0]!.getAttribute('data-clicked')).toBeNull();
	expect(levels[1]!.getAttribute('data-clicked')).toBeNull();

	levels[1]!.click();
	await expect.poll(() => levels[1]!.getAttribute('data-clicked')).toBe('1');
	expect(levels[0]!.getAttribute('data-clicked')).toBeNull();

	levels[0]!.click();
	await expect.poll(() => levels[0]!.getAttribute('data-clicked')).toBe('1');
}

test('CSR: a handler at every depth reads its own level element', async () => {
	const screen = await render(NestedPage);
	await expectOwnElementAtEveryDepth(screen.container as HTMLElement);
});

test('SSR resume: a handler at every depth reads its own level element', async () => {
	const screen = await renderSSR(NestedPage);
	await expectOwnElementAtEveryDepth(screen.container);
});

async function expectKeydownOwnElement(container: ParentNode) {
	const levels = contents(container, 3);

	levels[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
	await expect.poll(() => levels[2]!.getAttribute('data-keyed')).toBe('ArrowDown');
	expect(levels[0]!.getAttribute('data-keyed')).toBeNull();
	expect(levels[1]!.getAttribute('data-keyed')).toBeNull();
}

test('CSR: a keydown handler reads its own level element', async () => {
	const screen = await render(NestedPage);
	await expectKeydownOwnElement(screen.container as HTMLElement);
});

test('SSR resume: a keydown handler reads its own level element', async () => {
	const screen = await renderSSR(NestedPage);
	await expectKeydownOwnElement(screen.container);
});

// Nesting is not the only way to put two instances on a page.
async function expectSiblingsDoNotCross(container: ParentNode) {
	const levels = contents(container, 2);

	levels[0]!.click();
	await expect.poll(() => levels[0]!.getAttribute('data-clicked')).toBe('1');
	expect(levels[1]!.getAttribute('data-clicked')).toBeNull();

	levels[1]!.click();
	await expect.poll(() => levels[1]!.getAttribute('data-clicked')).toBe('1');
	expect(levels[0]!.getAttribute('data-clicked')).toBe('1');
}

test('CSR: two sibling top-level instances do not cross', async () => {
	const screen = await render(SiblingsPage);
	await expectSiblingsDoNotCross(screen.container as HTMLElement);
});

test('SSR resume: two sibling top-level instances do not cross', async () => {
	const screen = await renderSSR(SiblingsPage);
	await expectSiblingsDoNotCross(screen.container);
});

// A row handler is minted per component edge, so the widget it marks can only
// come from the instance the dispatching row stands in.
async function expectRowReadsItsWidget(container: ParentNode) {
	const widgets = [...container.querySelectorAll<HTMLElement>('[data-rows-widget]')];
	const cells = [...container.querySelectorAll<HTMLElement>('[data-rows-cell]')];
	expect(widgets.length).toBe(2);
	expect(cells.length).toBe(4);

	cells[3]!.click();
	await expect.poll(() => widgets[1]!.getAttribute('data-marked')).toBe('right:b');
	expect(widgets[0]!.getAttribute('data-marked')).toBeNull();

	cells[0]!.click();
	await expect.poll(() => widgets[0]!.getAttribute('data-marked')).toBe('left:a');
	expect(widgets[1]!.getAttribute('data-marked')).toBe('right:b');
}

test('CSR: a keyed-repeat row handler reads its own widget element', async () => {
	const screen = await render(RowsPage);
	await expectRowReadsItsWidget(screen.container as HTMLElement);
});

test('SSR resume: a keyed-repeat row handler reads its own widget element', async () => {
	const screen = await renderSSR(RowsPage);
	await expectRowReadsItsWidget(screen.container);
});

// Handles of one name in components of a file that holds more than one: each handler still reads its own component's.
async function expectPanelReadsItsOwn(container: ParentNode) {
	const boxes = [...container.querySelectorAll<HTMLElement>('[data-box]')];
	const panel = container.querySelector<HTMLElement>('[data-panel]')!;
	expect(boxes.length).toBe(2);

	container.querySelector<HTMLButtonElement>('[data-mark]')!.click();
	await expect.poll(() => panel.getAttribute('data-hit')).toBe('1');
	expect(boxes.map((box) => box.getAttribute('data-hit'))).toEqual([null, null]);

	boxes[1]!.click();
	await expect.poll(() => boxes[1]!.getAttribute('data-hit')).toBe('1');
	expect(boxes[0]!.getAttribute('data-hit')).toBeNull();
	expect(escaped).toEqual([]);
}

test("CSR: a component beside the file's other component reads its own handle", async () => {
	const screen = await render(BesidePage);
	await expectPanelReadsItsOwn(screen.container as HTMLElement);
});

test("SSR resume: a component beside the file's other component reads its own handle", async () => {
	const screen = await renderSSR(BesidePage);
	await expectPanelReadsItsOwn(screen.container);
});

test("CSR: a component inside the file's other component reads its own handle", async () => {
	const screen = await render(InsidePage);
	await expectPanelReadsItsOwn(screen.container as HTMLElement);
});

test("SSR resume: a component inside the file's other component reads its own handle", async () => {
	const screen = await renderSSR(InsidePage);
	await expectPanelReadsItsOwn(screen.container);
});

// The genuine ambiguity: a handler that stands in no instance at all names none,
// so the read is still refused rather than answering with whichever registered.
async function expectOutsideRefused(container: ParentNode) {
	const levels = contents(container, 2);
	const outside = container.querySelector<HTMLButtonElement>('[data-outside]');

	outside!.click();
	await expect
		.poll(() => container.querySelector('[data-outside-page]')?.getAttribute('data-ran'))
		.toBe('1');
	expect(levels[0]!.getAttribute('data-outside-hit')).toBeNull();
	expect(levels[1]!.getAttribute('data-outside-hit')).toBeNull();
	// The refusal is loud where it was asked, and it stops there.
	await expect
		.poll(() => container.querySelector('[data-outside-page]')?.getAttribute('data-refused'))
		.toBe(AMBIGUOUS);
	expect(escaped).toEqual([]);
}

test('CSR: a page-level read of a two-instance handle is refused', async () => {
	const screen = await render(OutsidePage);
	await expectOutsideRefused(screen.container as HTMLElement);
});

test('SSR resume: a page-level read of a two-instance handle is refused', async () => {
	const screen = await renderSSR(OutsidePage);
	await expectOutsideRefused(screen.container);
});
