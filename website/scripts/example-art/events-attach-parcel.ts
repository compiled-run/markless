// The clipboard for the attach signature sample: a delivery slip with the parcel, the address and a line to sign on, and the stamp that lands once it is signed.
import { PINK, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';

const PAPER = '<style>.p{fill:oklch(.914 .033 79)}.q{fill:oklch(.96 .02 85)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.q{fill:oklch(.27 .012 90)}}</style>';
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const scribble = (s: Sheet, x0: number, x1: number, y: number, seed: number) => {
	const pts: P[] = [];
	for (let x = x0, i = 0; x <= x1; x += 2.2, i++) pts.push([x, y + Math.sin(i * 1.7 + seed) * 1.6 + Math.sin(i * 0.6) * 0.6]);
	draw(s, pts, 0.8);
};

// Front on: the board, the sheet clipped to it, a parcel and its address up top, the signing line low down.
function clipboard(): string {
	const s = sheet(4101);
	const board = roundRect(6, 14, 194, 254, 9);
	const sheetOf = roundRect(18, 32, 182, 242, 2);
	shade(s, [[10, 254], [194, 252], [198, 258], [12, 260]], -0.9, 2);
	loop(s, board, 2.4);
	shade(s, [[186, 22], [192, 24], [192, 250], [186, 250]], -0.9, 1.6);
	loop(s, sheetOf, 1.4);
	shade(s, [[20, 238], [180, 238], [180, 241], [20, 241]], -0.9, 1.2);

	// The clip, with its rivets and the hole the board hangs from.
	const clip = roundRect(64, 4, 136, 36, 5);
	loop(s, clip, 2);
	loop(s, roundRect(86, 9, 114, 17, 4), 1.3);
	shade(s, box(66, 26, 134, 34), -0.9, 1.5);
	for (const x of [72, 128]) dot(s, x, 30, 1.6);

	// The parcel: a box with tape across it and a fragile arrow.
	const top: P[] = [[34, 60], [52, 52], [82, 56], [64, 64]];
	const front: P[] = [[34, 60], [64, 64], [64, 92], [34, 88]];
	const side: P[] = [[64, 64], [82, 56], [82, 84], [64, 92]];
	loop(s, top, 1.4);
	loop(s, front, 1.6);
	loop(s, side, 1.6);
	shade(s, side, -0.9, 1.7);
	draw(s, [[43, 56], [73, 60]], 2.2);
	draw(s, [[49, 61], [49, 89]], 2.2);
	draw(s, [[42, 82], [42, 72]], 0.9);
	draw(s, [[39.5, 75], [42, 71.5], [44.5, 75]], 0.9);

	// The address, written in a hurry, and a ruled box for the date.
	for (const [y, end] of [[58, 168], [68, 150], [78, 162], [88, 140]] as [number, number][]) scribble(s, 94, end, y, y);
	draw(s, [[30, 100], [170, 100]], 1);
	draw(s, [[30, 103], [170, 103]], 0.5);

	// The signing line, a cross where the pen goes, and the dotted edge of the box to sign in.
	draw(s, [[30, 216], [170, 216]], 1.5);
	draw(s, [[30, 202], [38, 210]], 1.6);
	draw(s, [[38, 202], [30, 210]], 1.6);
	for (let x = 26; x < 176; x += 6) draw(s, [[x, 124], [x + 2.5, 124]], 0.7);
	const fill = `<path class="p" d="${pathOf(board, true)}"/><path class="q" d="${pathOf(sheetOf, true)}"/><path class="p" d="${pathOf(clip, true)}"/>`;
	return svg(s, '0 0 200 260').replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}`);
}

// The rubber stamp's print: a pink wash with a double border, slightly worn.
function stamp(): string {
	const s = sheet(4141);
	dab(s, roundRect(6, 6, 114, 40, 5), PINK);
	loop(s, roundRect(4, 4, 116, 42, 6), 1.8);
	loop(s, roundRect(9, 9, 111, 37, 4), 0.9);
	for (const x of [14, 106]) draw(s, arc(x, 23, 2.5, 2.5, 0, 300, 8), 0.8);
	return svg(s, '0 0 120 46');
}

write('events-attach-clipboard', clipboard());
write('events-attach-stamp', stamp());
