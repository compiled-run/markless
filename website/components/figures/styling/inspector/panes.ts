// The browser's element inspector as two inked panes: the elements tree on the left, the rules for the picked element on the right, each a sheet with a hatched toolbar.
import { at, box, hatch, line, outline, shape, stroke } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';

export const PANE_W = 640;
export const PANE_H = 372;
/** Code size, in viewBox units. */
export const FONT = 12;
const BAR = 54;
/** Row pitch in viewBox units: tall enough that a row is a 40 px target at 390 px. */
export const ROW = 34;
const FIRST = BAR / 2 + 30;
const PAD = 16;

/** One pane: the sheet, its hatched toolbar (with a blank filter field on the rules pane), and its shadow. */
function paneArt(seed: number, field: boolean) {
	const body = box(8, 6, PANE_W - 14, PANE_H - 16, 8);
	const bar = box(12, 10, PANE_W - 18, BAR, 5);
	const shadow: P[] = [[PANE_W - 14, 30], [PANE_W - 2, 42], [PANE_W - 2, PANE_H - 4], [30, PANE_H - 4], [18, PANE_H - 16], [PANE_W - 14, PANE_H - 16]];
	const filter = box(30, 20, 330, 44, 10);
	return {
		body: shape(body),
		bar: hatch(bar, -0.9, 5, seed + 1, { cluster: 4, skip: 0.45, trim: 0.5 }),
		shadow: hatch(shadow, 1.2, 3.2, seed + 2, { cluster: 4, skip: 0.3, trim: 0.45 }),
		field: field ? shape(filter) : '',
		ink:
			outline(body, { w: 1.9, heavy: 1.5, seed: seed + 3, centre: [PANE_W / 2, PANE_H / 2] }) +
			stroke([[10, BAR], [PANE_W / 2, BAR + 0.8], [PANE_W - 16, BAR]], { w: 1.3, seed: seed + 4, over: 0.6 }) +
			(field ? outline(filter, { w: 1, seed: seed + 5 }) : ''),
		guides: shape([[0, BAR], [PANE_W, BAR + 0.4]], false) + shape([[PAD * 2, 0], [PAD * 2 + 0.4, PANE_H]], false),
	};
}

/** The band behind a picked row, washed in, and the hit box a press lands in, for row `n`. */
function rowArt(n: number, seed: number) {
	const y = FIRST + n * ROW;
	const band = box(14, (y - ROW / 2 - 4) * 2, PANE_W - 20, (y + ROW / 2 - 4) * 2, 4);
	return {
		band: shape(band),
		edge: line([[14, (y + ROW / 2 - 4) * 2], [PANE_W - 20, (y + ROW / 2 - 4) * 2 + 0.6]], { w: 0.9, seed: seed + n }),
		hit: shape(box(14, (y - ROW / 2 - 4) * 2, PANE_W - 20, (y + ROW / 2 - 4) * 2)),
		y,
	};
}

/** A small colour square, as inspectors put before a colour value. */
function chipArt(x: number, y: number, seed: number) {
	const square = box(x * 2, (y - FONT + 1.5) * 2, (x + FONT) * 2, (y + 1.5) * 2, 3);
	return { fill: shape(square), ink: outline(square, { w: 1.3, heavy: 0.7, seed }) };
}

const ch = (n: number) => Math.round(n * FONT * 0.6 * 10) / 10;

export function panesArt() {
	const rows = [0, 1, 2, 3].map((n) => rowArt(n, 8100));
	const ruleY = [0, 1, 2].map((n) => FIRST + n * 30);
	return {
		width: at(PANE_W),
		height: at(PANE_H),
		elements: paneArt(8000, false),
		styles: paneArt(8200, true),
		rows,
		/** Where tree text starts at each nesting depth. */
		indent: [PAD + 10, PAD + 10 + ch(2)],
		/** The caret beside <main>, open and shut. */
		caret: {
			shut: shape([[PAD * 2, (FIRST - 10) * 2], [PAD * 2 + 10, (FIRST - 5) * 2], [PAD * 2, FIRST * 2]]),
			open: shape([[PAD * 2 - 1, (FIRST - 9) * 2], [PAD * 2 + 11, (FIRST - 9) * 2], [PAD * 2 + 5, (FIRST - 1) * 2]]),
		},
		rule: {
			y: ruleY,
			x: [PAD, PAD + ch(2)],
			/** The file and line, right-aligned on the selector's line. */
			sourceX: at(PANE_W - 40),
			chip: chipArt(PAD + ch(2 + 'background: '.length), ruleY[1] ?? 0, 8300),
			valueX: PAD + ch(2 + 'background: '.length) + FONT + 5,
		},
	};
}
