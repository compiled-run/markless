// The submarine for the Shared "stays while the user moves between pages" round: three depths, the sub, its lever, and the creatures that ride along.
import { PINK, YELLOW, arc, dab, draw, dot, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, finish, onAccent, wave } from './computed-chain-kit.ts';

const WHITE = '#fbf6ea';
const VIOLET = '#c9a6e0';
const ORANGE = '#f2a86e';
const GREY = '#c9c6bd';
const MOSS = '#a9b98a';

// A depth is 200 x 230; the sub's hull sits about y 120 to 160.
function depth(kind: 'surface' | 'reef' | 'trench', seed: number): string {
	const s = sheet(seed);
	const shapes: P[][] = [];
	let marks = '';
	if (kind === 'surface') {
		draw(s, wave(0, 200, 122, 2.2, 26), 1.7);
		for (const y of [140, 162, 190]) draw(s, wave(14 + (y % 4) * 10, 186 - (y % 3) * 12, y, 1.2, 20), 0.6);
		const sun: P[] = arc(168, 34, 14, 14, 0, 360, 20);
		dab(s, sun, YELLOW);
		marks += onAccent(s, () => loop(s, sun, 1.3));
		for (const [x, y] of [[30, 40], [60, 24]] as P[]) draw(s, arc(x, y, 12, 4, 200, 340, 8), 0.9);
	}
	if (kind === 'reef') {
		draw(s, wave(0, 200, 214, 2, 40), 1.6);
		shade(s, [[0, 216], [200, 216], [200, 230], [0, 230]], 0.6, 4);
		for (const [x, h, colour] of [[18, 46, RED], [176, 38, PINK]] as const) {
			const trunk = (a: P, b: P): P[] => [[a[0] - 3, a[1]], [b[0] - 2, b[1]], [b[0] + 2, b[1]], [a[0] + 3, a[1]]];
			const parts = [trunk([x, 214], [x, 214 - h]), trunk([x, 196], [x - 12, 196 - h / 2]), trunk([x, 190], [x + 12, 190 - h / 2])];
			for (const part of parts) dab(s, part, colour);
			marks += onAccent(s, () => {
				for (const part of parts) loop(s, part, 1.1);
			});
		}
		for (const [x, lean] of [[46, 1], [150, -1]] as const) {
			const frond: P[] = Array.from({ length: 8 }, (_, i) => [x + Math.sin(i * 0.9) * 3 * lean, 214 - i * 5]);
			dab(s, [...frond.map(([px, py]): P => [px - 2.5, py]), ...frond.reverse().map(([px, py]): P => [px + 2.5, py])], GREEN);
			marks += onAccent(s, () => draw(s, frond, 1.4));
		}
		for (const [x, y, r] of [[120, 60, 3], [126, 46, 2], [118, 34, 1.5], [60, 80, 2.5]] as const) loop(s, ellipse(x, y, r, r, 10), 0.8);
	}
	if (kind === 'trench') {
		const left: P[] = [[0, 0], [22, 0], [30, 40], [20, 90], [34, 140], [24, 190], [36, 230], [0, 230]];
		const right: P[] = [[200, 0], [180, 0], [172, 50], [184, 100], [168, 150], [182, 200], [174, 230], [200, 230]];
		for (const wall of [left, right]) {
			shapes.push(wall);
			loop(s, wall, 1.6);
			shade(s, wall, -0.9, 2.2);
		}
		for (const [x, y] of [[60, 30], [140, 52], [90, 70], [120, 196], [70, 210], [150, 120], [56, 150]] as P[]) dot(s, x, y, 0.9);
	}
	return finish(s, '0 0 200 230', shapes, marks);
}

// The sub, 130 x 80, facing right; the lever's pivot is on the deck at (94, 34).
function sub(): string {
	const s = sheet(8301);
	const hull: P[] = ellipse(64, 52, 54, 20, 40);
	const tower = roundRect(44, 18, 76, 36, 4);
	dab(s, hull, ORANGE);
	dab(s, tower, ORANGE);
	const ports = [40, 62, 84].map((x) => ellipse(x, 52, 5, 5, 14));
	for (const port of ports) dab(s, port, BLUE);
	const marks = onAccent(s, () => {
		loop(s, tower, 1.6);
		loop(s, hull, 1.9);
		for (const port of ports) loop(s, port, 1.2);
		shade(s, ellipse(64, 64, 40, 6, 14), -0.9, 2);
		draw(s, [[20, 44], [108, 44]], 0.6);
	});
	draw(s, [[66, 18], [66, 6], [76, 6]], 1.6);
	loop(s, roundRect(74, 3, 80, 9, 1.5), 1.1);
	const fin: P[] = [[8, 40], [2, 30], [6, 30], [14, 44]];
	const prop: P[] = [[6, 50], [-2, 42], [2, 40], [8, 48], [10, 56], [4, 64], [0, 62], [6, 54]];
	dab(s, prop, GREY);
	const back = onAccent(s, () => loop(s, prop, 1.2));
	loop(s, fin, 1.3);
	return finish(s, '-4 0 134 80', [], marks + back);
}

// The lever, 20 x 40, standing up from its pivot at (10, 37).
function lever(): string {
	const s = sheet(8331);
	draw(s, [[10, 37], [10, 9]], 2.4);
	loop(s, ellipse(10, 37, 4, 2.5, 10), 1.3);
	const knob = ellipse(10, 8, 7, 7, 18);
	dab(s, knob, PINK);
	return finish(s, '0 0 20 40', [], onAccent(s, () => {
		loop(s, knob, 1.4);
		draw(s, arc(8, 6, 3, 2, 190, 290, 5), 0.8);
	}));
}

// A gull, 42 x 34, sitting on the water, facing right.
function gull(): string {
	const s = sheet(8351);
	const body: P[] = [[2, 20], [14, 16], [24, 14], [27, 8], [32, 5], [37, 8], [36, 13], [32, 16], [36, 22], [28, 28], [10, 28]];
	const wing: P[] = [[6, 18], [22, 15], [30, 19], [22, 24], [0, 17]];
	const beak: P[] = [[36, 8], [42, 10], [36, 11]];
	dab(s, body, WHITE);
	dab(s, wing, GREY);
	dab(s, beak, YELLOW);
	return finish(s, '0 0 44 34', [], onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, wing, 1.1);
		loop(s, beak, 1);
		shade(s, [[0, 17], [8, 17], [8, 21], [2, 20]], -0.9, 1.2);
		dot(s, 33, 8.5, 1.2);
		dot(s, 40, 10.4, 0.7);
	}));
}

// An octopus, 44 x 44, its arms curling out below.
function octopus(): string {
	const s = sheet(8371);
	const head: P[] = [...arc(22, 16, 13, 14, 160, 380, 18), [34, 26], [10, 26]];
	const arms: P[][] = [-1, -0.4, 0.4, 1].map((side) => {
		const out: P[] = Array.from({ length: 7 }, (_, i) => [22 + side * (6 + i * 2.6) + Math.sin(i) * 1.5, 25 + i * 2.6 - (i > 4 ? (i - 4) * 3 : 0)]);
		const back = out.map(([x, y]): P => [x - side * 2.4, y + 2.4]).reverse();
		return [...out, ...back];
	});
	dab(s, head, VIOLET);
	for (const arm of arms) dab(s, arm, VIOLET);
	return finish(s, '0 0 44 44', [], onAccent(s, () => {
		loop(s, head, 1.4);
		for (const arm of arms) loop(s, arm, 1);
		dot(s, 17, 16, 1.6);
		dot(s, 27, 16, 1.6);
		draw(s, arc(22, 21, 3, 1.4, 20, 160, 5), 0.8);
	}));
}

// An anglerfish, 48 x 36, facing right, jaw open, its lure lit.
function angler(): string {
	const s = sheet(8391);
	const body: P[] = [[4, 18], [12, 8], [26, 6], [38, 12], [44, 18], [36, 21], [44, 26], [34, 32], [18, 32], [8, 28]];
	const tail: P[] = [[4, 18], [0, 10], [0, 28]];
	const lure = ellipse(44, 2, 3.4, 3.4, 12);
	dab(s, body, MOSS);
	dab(s, tail, MOSS);
	dab(s, lure, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, tail, 1.1);
		loop(s, lure, 1);
		for (const x of [36, 39, 42]) draw(s, [[x, 20], [x + 1, 23]], 0.8);
		dot(s, 28, 13, 2);
		shade(s, [[12, 22], [30, 26], [30, 30], [14, 30]], -0.9, 1.6);
	});
	draw(s, [[30, 7], [36, -2], [42, 0]], 1.1);
	return finish(s, '0 -4 48 40', [], marks);
}

write('spages2-depth-surface', depth('surface', 8201));
write('spages2-depth-reef', depth('reef', 8221));
write('spages2-depth-trench', depth('trench', 8241));
write('spages2-sub', sub());
write('spages2-lever', lever());
write('spages2-gull', gull());
write('spages2-octopus', octopus());
write('spages2-angler', angler());
