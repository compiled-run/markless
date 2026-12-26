import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import { MenuPage } from './family-after-reset/menu-page.tsui';
import { ModalPage } from './family-after-reset/modal-page.tsui';
import { PopoverPage } from './family-after-reset/popover-page.tsui';
import { SelectPage } from './family-after-reset/select-page.tsui';
import { service } from './family-after-reset/service.ts';
import { TabsPage } from './family-after-reset/tabs-page.tsui';

// A @markless/ui family in a header keeps working after the `@try` below it fails and `reset` recovers it.
const errors: unknown[] = [];
function record(event: ErrorEvent | PromiseRejectionEvent) {
	errors.push('reason' in event ? event.reason : event.error);
}
beforeEach(() => {
	errors.length = 0;
	window.addEventListener('error', record);
	window.addEventListener('unhandledrejection', record);
});
afterEach(async () => {
	window.removeEventListener('error', record);
	window.removeEventListener('unhandledrejection', record);
	for (let unwind = 0; unwind < 3; unwind++) {
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
	await cleanup();
});

const WAIT = { timeout: 5_000, interval: 10 };

function find(root: ParentNode, selector: string): HTMLElement {
	const target = root.querySelector<HTMLElement>(selector);
	if (!target) throw new Error(`Expected ${selector} in the rendered DOM.`);
	return target;
}

async function failThenReset(root: ParentNode, id: string) {
	await expect
		.poll(() => root.querySelector('[data-error]')?.textContent, WAIT)
		.toMatch(`${id} offline`);
	service.down.clear();
	find(root, '[data-reset]').click();
	await expect.poll(() => root.querySelector('[data-ok]')?.textContent, WAIT).toBe(`${id} ready`);
	expect(root.querySelector('[data-error]')).toBeNull();
}

async function familyWorks(root: ParentNode, opens: boolean) {
	const trigger = find(root, '[data-trigger]');
	trigger.click();
	if (opens) await expect.poll(() => trigger.getAttribute('aria-expanded'), WAIT).toBe('true');
	find(root, '[data-item="dark"]').click();
	await expect.poll(() => root.querySelector('[data-mode]')?.textContent, WAIT).toBe('dark');
	expect(errors).toEqual([]);
}

const FAMILIES = [
	{ name: 'menu', Page: MenuPage, opens: true },
	{ name: 'select', Page: SelectPage, opens: true },
	{ name: 'popover', Page: PopoverPage, opens: true },
	{ name: 'modal', Page: ModalPage, opens: true },
	{ name: 'tabs', Page: TabsPage, opens: false },
] as const;

for (const { name, Page, opens } of FAMILIES) {
	test(`CSR: a ${name} in the header works after reset recovers a first-load failure`, async () => {
		service.down = new Set(['first']);
		const root = (await render(Page)).container;
		await failThenReset(root, 'first');
		await familyWorks(root, opens);
	});
}

// The SSR harness rewrites only a literal call naming an imported page, so each family is spelled out.
async function servedRefresh(root: ParentNode, opens: boolean) {
	await expect.poll(() => root.querySelector('[data-ok]')?.textContent, WAIT).toBe('first ready');
	service.down = new Set(['later']);
	find(root, '[data-switch]').click();
	await failThenReset(root, 'later');
	await familyWorks(root, opens);
}
test('SSR: a menu in the header works after reset recovers a failed refresh', async () => {
	await servedRefresh((await renderSSR(MenuPage)).container, true);
});
test('SSR: a select in the header works after reset recovers a failed refresh', async () => {
	await servedRefresh((await renderSSR(SelectPage)).container, true);
});
test('SSR: a popover in the header works after reset recovers a failed refresh', async () => {
	await servedRefresh((await renderSSR(PopoverPage)).container, true);
});
test('SSR: a modal in the header works after reset recovers a failed refresh', async () => {
	await servedRefresh((await renderSSR(ModalPage)).container, true);
});
test('SSR: a tabs in the header works after reset recovers a failed refresh', async () => {
	await servedRefresh((await renderSSR(TabsPage)).container, false);
});
