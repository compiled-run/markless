// The metro ticket gate for Links "your function can change the page": the gate, its two paddles, two transit cards, the station sign and the train behind on the platform.
// Run from website/: node --experimental-strip-types scripts/example-art/links2-navigate-gate.ts
import { YELLOW, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const STEEL = '#c3c9d6';
const GLASS = '#bfe3e0';
const BLUE = '#a9cdea';
const WORN = '#ddd6c8';
const TRAIN = '#f2c57c';
const WHITE = '#fbf7ee';

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The gate fills the scene, 200 x 150: cabinets at x 60 to 90 and 148 to 178 on a floor at y 142; the reader's pad on the right cabinet at (163, 58).
function gate(): string {
	const s = sheet(7101);
	const left = roundRect(60, 56, 90, 142, 4);
	const right = roundRect(148, 56, 178, 142, 4);
	const pad = ellipse(163, 58, 13, 5, 32);
	const screen = roundRect(152, 66, 174, 79, 1.5);
	const marks = onAccent(s, () => {
		dab(s, left, STEEL);
		dab(s, right, STEEL);
		loop(s, left, 1.8);
		loop(s, right, 1.8);
		for (const x0 of [60, 148]) {
			draw(s, [[x0 + 2, 62], [x0 + 28, 62]], 1);
			loop(s, box(x0 + 4, 118, x0 + 26, 136), 0.8);
			shade(s, box(x0 + 21, 64, x0 + 29, 141), -0.9, 2.4);
		}
		dab(s, pad, YELLOW);
		loop(s, pad, 1.3);
		loop(s, ellipse(163, 58, 6.5, 2.4, 20), 0.8);
		dab(s, screen, '#2d2a24');
		loop(s, screen, 1.1);
		dot(s, 75, 70, 2.4);
		dot(s, 163, 92, 2.4);
	});
	draw(s, [[2, 142], [198, 142]], 1.6);
	draw(s, [[2, 147], [198, 147]], 0.9);
	return finish(s, '0 0 200 150', [left, right], marks);
}

// A paddle is 30 x 30, hinged on its cabinet's edge: the left one on its left, the right one on its right.
function paddle(right: boolean): string {
	const s = sheet(right ? 7211 : 7201);
	const flip = (points: P[]): P[] => (right ? points.map(([x, y]) => [30 - x, y] as P) : points);
	const glass = flip([[0, 4], [24, 2], [29, 8], [29, 24], [24, 28], [0, 26]]);
	const marks = onAccent(s, () => {
		dab(s, glass, GLASS);
		loop(s, glass, 1.4);
		draw(s, flip([[3, 15], [26, 14]]), 2.2);
		draw(s, flip([[6, 7], [12, 7]]), 0.6);
		draw(s, flip([[6, 10], [9, 10]]), 0.6);
	});
	return finish(s, '0 0 30 30', [glass], marks);
}

// A card is 52 x 33: the new one blue, the old one worn and creased.
function card(old: boolean): string {
	const s = sheet(old ? 7311 : 7301);
	const body = roundRect(1.5, 1.5, 50.5, 31.5, 3.5);
	const marks = onAccent(s, () => {
		dab(s, body, old ? WORN : BLUE);
		loop(s, body, 1.4);
		dab(s, box(1.8, 6.5, 50.2, 11), old ? '#c9c0ae' : '#8fb7d9');
		for (const r of [2.4, 4.4, 6.4]) draw(s, [[40 + r * 0.2, 20 - r], [40 + r, 20], [40 + r * 0.2, 20 + r]], 0.8);
		if (old) {
			draw(s, [[14, 1.8], [17, 12], [15, 21], [18, 31.4]], 0.6);
			shade(s, [[2, 22], [11, 24], [11, 31], [3, 31]], -0.9, 1.8);
		}
	});
	return finish(s, '0 0 52 33', [body], marks);
}

// The station sign hangs over the aisle: 64 x 26 with its two wires.
function sign(): string {
	const s = sheet(7401);
	const board = roundRect(2, 8, 62, 25, 2);
	const marks = onAccent(s, () => {
		dab(s, board, WHITE);
		loop(s, board, 1.4);
	});
	draw(s, [[12, 0], [12, 8]], 0.9);
	draw(s, [[52, 0], [52, 8]], 0.9);
	return finish(s, '0 0 64 26', [board], marks);
}

// The train behind the gate on the platform, 120 x 76, front on with its doors open.
function train(): string {
	const s = sheet(7501);
	const body = roundRect(4, 6, 116, 76, 10);
	const marks = onAccent(s, () => {
		dab(s, body, TRAIN);
		loop(s, body, 1.7);
		for (const x of [12, 88]) {
			dab(s, roundRect(x, 16, x + 20, 34, 2), WHITE);
			loop(s, roundRect(x, 16, x + 20, 34, 2), 1.1);
		}
		dab(s, box(44, 14, 76, 76), '#2d2a24');
		loop(s, box(44, 14, 76, 76), 1.2);
		draw(s, [[4, 44], [44, 44]], 1);
		draw(s, [[76, 44], [116, 44]], 1);
		dab(s, ellipse(20, 58, 4, 4, 14), WHITE);
		dab(s, ellipse(100, 58, 4, 4, 14), WHITE);
		loop(s, ellipse(20, 58, 4, 4, 14), 0.9);
		loop(s, ellipse(100, 58, 4, 4, 14), 0.9);
		shade(s, [[96, 8], [114, 14], [114, 74], [96, 76]], -0.9, 2.4);
	});
	return finish(s, '0 0 120 76', [body], marks);
}

write('links2-gate', gate());
write('links2-gate-paddle-left', paddle(false));
write('links2-gate-paddle-right', paddle(true));
write('links2-gate-card-new', card(false));
write('links2-gate-card-old', card(true));
write('links2-gate-sign', sign());
write('links2-gate-train', train());
