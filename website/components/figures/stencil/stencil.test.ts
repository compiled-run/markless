import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { behind, describe as say, DURATION, gapOf, leaving, MOTIONS, moveOf, MOVE, SHEETS, START, step } from './model.ts';
import { CONTROLS, drawing } from './stencil.ts';

const drawn = drawing();
const piece = readFileSync(new URL('./stencil-anatomy.tsui', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../pages/start/reading-tsui.mdx', import.meta.url), 'utf8');
const variants = readFileSync(new URL('../../../pages/_stencil-variants.mdx', import.meta.url), 'utf8');

describe('a card with brace windows over sheets of different kinds', () => {
	it('shows a different kind of expression on each sheet, and its result', () => {
		expect(SHEETS.map((sheet) => sheet.lines.join(' '))).toEqual(['name', 'guests.length', 'name.toUpperCase()', "name + '!'"]);
		expect(SHEETS.map((sheet) => sheet.result)).toEqual(['Ada', '2', 'ADA', 'Ada!']);
		expect(say(step(START, 1, 0))).toBe('The braces now hold guests.length, and show its result: 2. The card and its braces stayed put.');
	});

	it('steps forward and back through the pile, wrapping at both ends', () => {
		expect(step(START, -1, 0).top).toBe(3);
		let view = START;
		for (let i = 0; i < 4; i++) view = step(view, 1, i * MOVE);
		expect(view.top).toBe(0);
	});

	it('sends the top sheet to the back on next and brings the back one to the top on previous', () => {
		const next = step(START, 1, 0);
		expect([next.top, leaving(next), moveOf(next), behind(next, 3)]).toEqual([1, 0, 'next-odd', 0]);
		const prev = step(START, -1, 0);
		expect([prev.top, leaving(prev), moveOf(prev), behind(prev, 1)]).toEqual([3, 0, 'prev-odd', 0]);
		expect(moveOf(START)).toBe('rest');
	});

	it('ignores a press while the pile is still moving, so ten quick presses make one calm move', () => {
		let view = START;
		for (let i = 0; i < 10; i++) view = step(view, 1, 1000 + i * 25);
		expect(view.top).toBe(1);
		expect(say(view)).toContain('guests.length');
		expect(step(view, 1, 1000 + MOVE).top).toBe(2);
		expect(step(view, 1, 1001, 0).top).toBe(2);
	});

	it('offers one figure with a motion prop, the stack by default, each motion ignoring presses until it lands', () => {
		expect(MOTIONS).toEqual(['stack', 'flip', 'pull', 'rewrite', 'fan']);
		expect(piece).toContain("motion ?? 'stack'");
		for (const motion of MOTIONS) {
			expect(gapOf(motion)).toBeGreaterThan(DURATION[motion]);
			expect(piece).toContain(`[data-motion='${motion}'][data-move='next-odd']`);
			expect(piece).toContain(`[data-motion='${motion}'][data-move='prev-even']`);
		}
		expect(MOVE).toBe(gapOf('stack'));
	});

	it('places every variant on the variants page', () => {
		for (const motion of MOTIONS.slice(1)) expect(variants).toContain(`<StencilAnatomy motion="${motion}" />`);
	});

	it('keeps the pile and every move inside the drawing, and has no slide-off or fade', () => {
		expect(piece).not.toContain('--left');
		expect(piece).not.toContain('opacity 120ms');
		expect(piece).not.toContain('onVisible');
		expect(drawn.top).toBeLessThanOrEqual(16 - 16 - 6);
		expect(drawn.top + drawn.height).toBeGreaterThanOrEqual(290 + 42 + 8 + 4);
	});

	it('has no drag, and the card reads no state', () => {
		expect(piece).not.toContain('onPointerMove');
		expect(piece).not.toContain('onPointerDown');
		const card = piece.slice(piece.indexOf('<g class="card"'), piece.indexOf('</g>', piece.indexOf('<g class="card"')));
		expect(card).toContain('{WORD}');
		expect(card).not.toContain('view');
		expect(piece).toContain('aria-label="Previous sheet"');
		expect(piece).toContain('aria-label="Next sheet"');
		expect(piece).not.toContain('class="press"');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
	});

	it('gives each arrow a tap target of at least 44 px at 390 px wide', () => {
		expect((CONTROLS.hit * 358) / drawn.width).toBeGreaterThanOrEqual(44);
	});

	it('draws one paper for the pile and four contents, the same every time', () => {
		expect(drawn.sheets.map((sheet) => sheet.result)).toEqual(['Ada', '2', 'ADA', 'Ada!']);
		expect(drawn.card.braces.length).toBeGreaterThan(2000);
		expect(drawn.card.shadowHatch.split('M').length).toBeGreaterThan(30);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(drawn));
		expect(JSON.stringify(drawn).length).toBeLessThan(110_000);
	});

	it('sits under the values heading on the reading page', () => {
		expect(page).toContain("import StencilAnatomy from '../../components/figures/stencil/stencil-anatomy.tsui';");
		expect(page.indexOf('<StencilAnatomy motion="fan" />')).toBeGreaterThan(page.indexOf('holds a value'));
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by stencil.test.ts from stencil.ts. Run the figure tests with -u to refresh.
import type { drawing } from './stencil.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(drawn, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./stencil.art.ts');
	});
});
