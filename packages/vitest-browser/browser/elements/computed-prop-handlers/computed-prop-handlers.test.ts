import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSRPhased } from '../../../src/index.ts';
import { renderProgressiveSSR, resetExecutedModules } from '../../support/progressive-helpers.ts';
import ClosePage from './close-page.tsui';

afterEach(async () => {
	resetExecutedModules();
	await cleanup();
});

const escape = () =>
	document.body.dispatchEvent(
		new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
	);
const closedTo = (container: HTMLElement) =>
	[...container.querySelectorAll('[data-sheet] output')].map((output) => output.textContent);

const mounts = {
	csr: async () => (await render(ClosePage)).container as unknown as HTMLElement,
	ssr: async () => (await renderProgressiveSSR(renderSSRPhased(ClosePage))).container,
};

for (const mode of ['csr', 'ssr'] as const) {
	test(`${mode}: a child's onDocumentKeyDown reads props the parent passed from a computed and a computed's field`, async () => {
		const container = await mounts[mode]();
		escape();
		await expect.poll(() => closedTo(container)).toEqual(['/jobs?view=all', '/jobs?open=none']);
		container.querySelector<HTMLElement>('[data-list]')!.click();
		escape();
		await expect
			.poll(() => closedTo(container))
			.toEqual(['/queue?view=all', '/queue?open=none']);
	});

	test(`${mode}: a child's onClick reads props the parent passed from a computed and a computed's field`, async () => {
		const container = await mounts[mode]();
		for (const button of container.querySelectorAll<HTMLElement>('[data-sheet] button'))
			button.click();
		await expect
			.poll(() => closedTo(container))
			.toEqual(['/jobs?view=all#button', '/jobs?open=none#button']);
	});
}
