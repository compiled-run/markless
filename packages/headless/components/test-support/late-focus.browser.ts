import { render, renderSSR } from '@markless/vitest-browser';
import { page } from 'vite-plus/test/browser';
import { expect, test } from 'vitest';
import LateFocus from './scenarios/late-focus.tsui';

const Elsewhere = page.getByTestId('elsewhere');
const Heard = page.getByTestId('heard');
const PARTS = ['toolbar', 'menubar', 'gridlist', 'table', 'tree'] as const;

function el(locator: { element(): Element | null }) {
	const found = locator.element();
	if (!(found instanceof HTMLElement)) throw new Error('Expected the part to be on the page.');
	return found;
}

// A part's focus code is loaded on the first focus, so a quick second Tab leaves the
// part before that code runs. The two moves here have nothing between them, which
// makes the code late on every machine.
for (const mode of ['CSR', 'SSR'] as const) {
	for (const part of PARTS) {
		test(`${mode}: ${part} does not pull focus back from a reader who has moved on`, async () => {
			if (mode === 'CSR') await render(LateFocus);
			else await renderSSR(LateFocus);
			const root = el(page.getByTestId(part));

			root.focus();
			el(Elsewhere).focus();
			await expect.poll(() => el(Heard).textContent).toBe(part);
			expect(document.activeElement).toBe(el(Elsewhere));
			expect(root.getAttribute('tabindex'), 'the part can still be reached with Tab').toBe(
				'0',
			);

			// Coming back and staying still hands focus to what the part holds.
			root.focus();
			await expect
				.poll(
					() => document.activeElement !== root && root.contains(document.activeElement),
				)
				.toBe(true);
			await expect.poll(() => root.getAttribute('tabindex')).toBe('-1');
		});
	}
}
