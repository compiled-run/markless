import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderServerHTML, renderSSRPhased, renderStreamShell } from '../../../src/index.ts';
import { renderProgressiveSSR, resetExecutedModules } from '../../support/progressive-helpers.ts';
import ListPage from './list-page.tsui';

afterEach(async () => {
	resetExecutedModules();
	await cleanup();
});

const hrefs = (container: HTMLElement) =>
	[...container.querySelectorAll('[data-sheet] a')].map((link) => link.getAttribute('href'));
const press = (container: HTMLElement, selector: string) =>
	container.querySelector<HTMLElement>(selector)!.click();

const mounts = {
	csr: async () => (await render(ListPage)).container as unknown as HTMLElement,
	ssr: async () => (await renderProgressiveSSR(renderSSRPhased(ListPage))).container,
};

for (const mode of ['csr', 'ssr'] as const) {
	test(`${mode}: a keyed row built after load reads the address its ancestors pass through @try`, async () => {
		const container = await mounts[mode]();
		await expect
			.poll(() => hrefs(container))
			.toEqual(['/jobs?open=7', '/jobs?open=7&tab=activity']);
		press(container, '[data-close]');
		await expect.poll(() => hrefs(container)).toEqual([]);
		const seen = new Set<string>();
		const observer = new MutationObserver(() => {
			for (const href of hrefs(container)) seen.add(String(href));
		});
		observer.observe(container, { subtree: true, childList: true, attributes: true });
		press(container, '[data-open="6"]');
		await expect
			.poll(() => hrefs(container))
			.toEqual(['/jobs?open=6', '/jobs?open=6&tab=activity']);
		press(container, '[data-open="5"]');
		await expect
			.poll(() => hrefs(container))
			.toEqual(['/jobs?open=5', '/jobs?open=5&tab=activity']);
		observer.disconnect();
		expect([...seen].filter((href) => !href.startsWith('/jobs'))).toEqual([]);
	});
}

test('stream shell: a row\'s @try the browser settles reads the address its ancestors pass, never undefined', async () => {
	const shell = await renderStreamShell(ListPage);
	const { container } = renderServerHTML(shell);
	const seen = new Set<string>();
	const observer = new MutationObserver(() => {
		for (const href of hrefs(container)) seen.add(String(href));
	});
	observer.observe(container, { subtree: true, childList: true, attributes: true });
	await expect
		.poll(() => hrefs(container))
		.toEqual(['/jobs?open=7', '/jobs?open=7&tab=activity']);
	observer.disconnect();
	expect([...seen].filter((href) => !href.startsWith('/jobs'))).toEqual([]);
});
