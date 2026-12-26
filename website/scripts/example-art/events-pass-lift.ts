// The lift for the Events "pass your own values" sample: a cut-away building, its car on a cable, the call panel and its keys.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

// Floor levels, ground first; each storey is 45 tall and the shaft runs x 20..58.
const LEVELS = [218, 173, 128, 83];
const TOP = 38;
const SHAFT = [20, 58] as const;

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function plant(s: Sheet, x: number, y: number) {
	loop(s, [[x - 6, y - 10], [x + 6, y - 10], [x + 4.5, y], [x - 4.5, y]], 1.3);
	shade(s, [[x + 1, y - 9], [x + 5.5, y - 9], [x + 4, y - 1], [x + 1, y - 1]], -0.9, 1.6);
	for (const [dx, dy, bend] of [[-9, -24, -3], [-2, -29, 2], [6, -25, 4], [10, -17, 3], [-11, -15, -2]])
		draw(s, [[x, y - 10], [x + dx / 2 + bend, y - 10 + dy / 2], [x + dx, y - 10 + dy * 0.8]], 1.1);
}

function desk(s: Sheet, x: number, y: number) {
	draw(s, [[x - 14, y - 15], [x + 14, y - 15]], 1.6);
	draw(s, [[x - 12, y - 15], [x - 12, y]], 1.2);
	draw(s, [[x + 12, y - 15], [x + 12, y]], 1.2);
	loop(s, roundRect(x - 9, y - 31, x + 5, y - 20, 1.2), 1.3);
	shade(s, box(x - 8, y - 30, x + 4, y - 21), -0.9, 1.6);
	draw(s, [[x - 2, y - 20], [x - 2, y - 16]], 1.2);
	draw(s, [[x - 6, y - 15.5], [x + 2, y - 15.5]], 1.2);
	loop(s, roundRect(x + 6, y - 20, x + 11, y - 15.5, 0.8), 0.9);
	draw(s, [[x + 11, y - 19], [x + 13, y - 18], [x + 11, y - 16.5]], 0.7);
}

function shelf(s: Sheet, x: number, y: number) {
	loop(s, box(x - 10, y - 32, x + 10, y), 1.4);
	for (const row of [y - 21, y - 10.5]) draw(s, [[x - 10, row], [x + 10, row]], 1);
	for (const [bx, row, h] of [[-8, 0, 9], [-5, 0, 8], [-2, 0, 9.5], [3, 1, 8], [6, 1, 9], [-7, 2, 8.5]]) {
		const base = [y - 21, y - 10.5, y][row] ?? y;
		draw(s, [[x + bx, base - 0.5], [x + bx, base - h]], 1.9);
	}
	shade(s, box(x + 5, y - 31, x + 9.5, y - 1), -0.9, 1.8);
}

function door(s: Sheet, x: number, y: number) {
	loop(s, box(x - 9, y - 34, x + 9, y), 1.6);
	draw(s, [[x - 7, y - 32], [x + 7, y - 32]], 0.6);
	dot(s, x + 5, y - 16, 1.3);
	shade(s, box(x + 2, y - 33, x + 8, y - 1), -0.9, 2.4);
	draw(s, [[x - 13, y + 0.5], [x + 13, y + 0.5]], 1.2);
}

function windowOn(s: Sheet, x: number, y: number) {
	loop(s, roundRect(x - 9, y - 32, x + 9, y - 14, 1.2), 1.3);
	draw(s, [[x, y - 31.5], [x, y - 14.5]], 0.8);
	draw(s, [[x - 8.5, y - 23], [x + 8.5, y - 23]], 0.8);
	draw(s, [[x - 6, y - 21], [x - 2, y - 28]], 0.5);
	draw(s, [[x + 3, y - 16], [x + 6, y - 21]], 0.5);
	draw(s, [[x - 11, y - 13], [x + 11, y - 13]], 1.3);
}

function building(): string {
	const s = sheet(1101);
	shade(s, [[2, 218], [148, 218], [150, 228], [4, 228]], -0.9, 2.3);
	shade(s, [[100, 218], [146, 218], [149, 226], [106, 226]], 0.55, 1.6);
	draw(s, [[0, 218.5], [150, 218]], 1.8);

	// The shaft is a cut-away: its back wall sits in shadow, with the guide rails on it.
	const [l, r] = SHAFT;
	shade(s, box(l + 1, TOP + 1, r - 1, 217), -1.35, 3.4);
	shade(s, box(l + 1, TOP + 1, l + 6, 217), 0.6, 2);
	for (const x of [l + 3, r - 3]) draw(s, [[x, TOP + 1], [x, 217]], 0.7);
	draw(s, [[l, TOP], [l, 218]], 1.9);
	draw(s, [[r, TOP], [r, 218]], 1.9);

	// The motor room on the roof, with the pulley the cable runs over.
	loop(s, box(l - 2, 10, r + 2, TOP - 4), 1.7);
	shade(s, box(r - 8, 11, r + 1, TOP - 5), -0.9, 1.8);
	loop(s, ellipse(39, 20, 7, 7, 20), 1.3);
	dot(s, 39, 20, 1.4);
	draw(s, [[39, 27], [39, TOP - 3]], 0.9);

	// Roof slab and parapet.
	loop(s, box(8, TOP - 5, 142, TOP), 1.8);
	shade(s, box(9, TOP - 4.5, 141, TOP - 0.5), -0.9, 1.5);
	draw(s, [[14, TOP], [14, 218]], 2.2);
	draw(s, [[136, TOP], [136.5, 218]], 2.4);
	shade(s, box(132, TOP + 1, 135.5, 217), -0.9, 1.6);

	for (const level of LEVELS.slice(1)) {
		draw(s, [[14, level], [136, level]], 1.6);
		draw(s, [[r, level + 4], [136, level + 4]], 1);
		shade(s, box(r + 0.5, level + 0.5, 135.5, level + 3.5), -0.9, 1.4);
		draw(s, [[l - 6, level], [l, level]], 1);
		draw(s, [[r, level + 0.2], [r + 6, level + 0.2]], 1.4);
	}
	draw(s, [[r, 218], [r + 6, 218]], 1.4);

	const [g, f1, f2, f3] = LEVELS as [number, number, number, number];
	windowOn(s, 82, f3);
	plant(s, 116, f3);
	windowOn(s, 118, f2);
	desk(s, 86, f2);
	windowOn(s, 84, f1);
	shelf(s, 116, f1);
	windowOn(s, 82, g);
	door(s, 120, g);

	// Brick hints on the outer walls, a few here and there.
	for (const [x, y] of [[16, 60], [16, 150], [138, 100], [138, 190], [16, 196]] as P[]) {
		draw(s, [[x, y], [x + 3, y]], 0.6);
		draw(s, [[x + 1, y + 3], [x + 4, y + 3]], 0.6);
	}
	return svg(s, '0 0 150 230');
}

// The car hangs at the bottom of a tall strip; the cable runs above it and the shaft clips it.
function car(): string {
	const s = sheet(1131);
	const top = 192;
	const bottom = 228;
	draw(s, [[18.4, 0], [18.6, 80], [18.3, 150], [18.6, top - 5]], 0.9);
	draw(s, [[20, 0], [19.8, 90], [20.1, 160], [19.9, top - 5]], 0.7);
	loop(s, box(14, top - 6, 24, top), 1.2);
	const cage = roundRect(3, top, 35, bottom, 1.5);
	const fill = `<path class="p" d="${pathOf(cage, true)}"/>`;
	loop(s, cage, 2);
	draw(s, [[4, top + 3.5], [34, top + 3.5]], 0.9);
	draw(s, [[4, bottom - 3], [34, bottom - 3]], 1.2);
	shade(s, box(4, bottom - 3, 34, bottom - 0.5), -0.9, 1.4);
	draw(s, [[6, top + 20], [12, top + 20]], 1);
	shade(s, box(28, top + 4, 34, bottom - 3.5), -0.9, 2);

	// A passenger.
	loop(s, ellipse(20, top + 11, 3.6, 4, 14), 1.2);
	dot(s, 18.8, top + 10.4, 0.6);
	dot(s, 21.6, top + 10.4, 0.6);
	draw(s, arc(20.2, top + 12.4, 1.6, 1, 20, 160, 6), 0.6);
	draw(s, [[16, top + 18], [15, bottom - 3.5]], 1.3);
	draw(s, [[24, top + 18], [25, bottom - 3.5]], 1.3);
	draw(s, [[16, top + 18], [20, top + 15.5], [24, top + 18]], 1.2);
	draw(s, [[16, top + 20], [12, top + 20]], 1);
	shade(s, [[21, top + 18], [24, top + 18], [25, bottom - 4], [21, bottom - 4]], -0.9, 1.4);

	const paper = '.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}';
	return svg(s, '0 0 38 230').replace('<style>', `<style>${paper}`).replace('</style>', `</style>${fill}`);
}

function panel(): string {
	const s = sheet(1151);
	const plate = roundRect(3, 3, 57, 181, 5);
	loop(s, plate, 2);
	draw(s, [[54, 8], [54.5, 176]], 1.2);
	shade(s, box(51, 8, 54, 176), -0.9, 1.8);
	for (const [x, y] of [[9, 9], [51, 9], [9, 175], [51, 175]] as P[]) {
		loop(s, ellipse(x, y, 2, 2, 10), 0.8);
		draw(s, [[x - 1.3, y + 0.8], [x + 1.3, y - 0.8]], 0.6);
	}
	loop(s, roundRect(7, 15, 53, 37, 2.5), 1.5);
	shade(s, box(8, 16, 52, 19), -0.9, 1.3);
	return svg(s, '0 0 60 184');
}

function key(): string {
	const s = sheet(1171);
	loop(s, ellipse(20, 20, 16, 16, 30), 1.8);
	draw(s, arc(20, 20, 12.5, 12.5, 20, 160, 12), 0.8);
	shade(s, arc(20, 20, 16, 16, -10, 120, 12).concat(arc(20, 20, 13, 13, 120, -10, 12)), -0.9, 1.6);
	return svg(s, '0 0 40 40');
}

const blob = (colour: string, seed: number) => {
	const s = sheet(seed);
	dab(s, ellipse(20, 20, 13, 12.5, 22), colour);
	return svg(s, '0 0 40 40');
};

write('events-pass-building', building());
write('events-pass-car', car());
write('events-pass-panel', panel());
write('events-pass-key', key());
write('events-pass-key-lit', blob(YELLOW, 1181));
write('events-pass-key-press', blob(PINK, 1191));
