// One file open in an editor, drawn as a paper sheet with its file tab: a gutter of line numbers, four lines of its <style> block, and the colour swatch beside the rule's value.
import { at, box, curve, hatch, line, outline, shape, stroke } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';

export const EDITOR_W = 600;
export const EDITOR_H = 352;
/** Code size and line height, in viewBox units. */
export const FONT = 13;
const LEAD = 28;
/** The monospace advance, as a share of the font size. */
export const ADVANCE = 0.6;
const TAB = 26;
const CODE_X = 46;
const FIRST = 58;

const ch = (n: number) => n * FONT * ADVANCE;
const baseline = (row: number) => FIRST + row * LEAD;

/** The sheet, its tab and the torn bottom edge that says the file goes on. */
function sheetArt(seed: number) {
	const top = TAB * 2;
	const bottom = 326;
	const torn: P[] = Array.from({ length: 25 }, (_, i) => [590 - i * 24, bottom + ((i * 7) % 5) * 2 - (i % 2) * 3]);
	const body: P[] = [[10, top], [590, top], ...torn, [10, bottom]];
	const tab: P[] = [[10, top + 2], [10, 10], ...curve([[14, 4], [22, 2]], 3), [244, 2], ...curve([[252, 4], [256, 10]], 3), [256, top + 2]];
	const strip = box(256, 12, 590, top, 4);
	const shadow: P[] = [[590, top + 18], [606, top + 30], [606, bottom + 18], [30, bottom + 18], [16, bottom + 4], [590, bottom + 4]];
	const gutter = 82;
	return {
		body: shape(body) + shape(tab),
		strip: hatch(strip, -0.9, 5, seed + 1, { cluster: 4, skip: 0.5, trim: 0.5 }),
		shadow: hatch(shadow, 1.2, 3.2, seed + 2, { cluster: 4, skip: 0.3, trim: 0.45 }),
		guides: shape([[0, top], [EDITOR_W, top + 0.4]], false) + shape([[gutter, 0], [gutter + 0.4, EDITOR_H]], false),
		ink:
			outline(body, { w: 2, heavy: 1.6, seed: seed + 3, centre: [300, 180] }) +
			line(tab, { w: 1.6, heavy: 0.8, seed: seed + 4 }) +
			stroke([[256, top], [590, top + 0.5]], { w: 1.4, seed: seed + 5, over: 0.6 }) +
			stroke([[gutter, top + 14], [gutter, bottom - 14]], { w: 0.7, seed: seed + 6, over: 0.3 }),
		/** Where the file name sits on the tab. */
		name: [at(133), at(37)],
	};
}

/** The pressable swatch square, the focus ring drawn round the value, and the box a press lands in. */
function swatchArt(seed: number) {
	const y = baseline(2);
	const x = CODE_X + ch(4 + 'background: '.length);
	const size = FONT;
	const square = box(x * 2, (y - size + 1.5) * 2, (x + size) * 2, (y + 1.5) * 2, 3);
	const valueX = x + size + 5;
	const hit = box((x - 6) * 2, (y - 21) * 2, (valueX + ch(11) + 4) * 2, (y + 13) * 2, 10);
	return {
		square: shape(square),
		ink: outline(square, { w: 1.4, heavy: 0.8, seed: seed + 1 }),
		hit: shape(hit),
		ring: outline(box((x - 3) * 2, (y - 17) * 2, (valueX + ch(10.5)) * 2, (y + 8) * 2, 8), { w: 1.3, seed: seed + 2 }),
		valueX: Math.round(valueX * 10) / 10,
	};
}

export function editorArt(seed: number) {
	return {
		width: at(EDITOR_W),
		height: at(EDITOR_H),
		sheet: sheetArt(seed),
		swatch: swatchArt(seed + 20),
		/** Gutter number x, and each code line's indent x and baseline. */
		gutter: 34,
		rows: [0, 1, 2, 3].map((row) => ({ number: row + 3, y: baseline(row), x: Math.round((CODE_X + ch([0, 2, 4, 2][row] ?? 0)) * 10) / 10 })),
	};
}
