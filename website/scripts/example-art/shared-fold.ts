// The folding phone on the Shared "separate apps" trial: the open phone, a pepper mill on one screen and a baby elephant on the other.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

const WOOD = '#e2c296';
const GREY = '#c3c8d3';
const GREY_DEEP = '#a9afbd';

// A Catmull-Rom curve through the points, for the round shapes.
function smooth(points: P[], closed = false, steps = 8): P[] {
	const out: P[] = [];
	const n = points.length;
	const at = (i: number) => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
	const last = closed ? n : n - 1;
	for (let i = 0; i < last; i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const t2 = t * t;
			const t3 = t2 * t;
			const c = (a: number, b: number, d: number, e: number) => 0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (-a + 3 * b - 3 * d + e) * t3);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	if (!closed) out.push(points[n - 1]!);
	return out;
}

const mirror = (side: P[], axis: number): P[] => [...side, ...side.map(([x, y]): P => [2 * axis - x, y]).reverse()];

// Four units to the millimetre: open the body is 164.6 x 117.8 mm, closed 84.1 x 117.8 mm.
const reversed = (points: P[]): P[] => [...points].reverse();

// The phone open flat, 680 x 492: one screen across both halves inside a thin dark bezel; its screen is x 21 to 655, y 25 to 471, the crease at x 338.
function phone(crease = true): string {
	const s = sheet(7111);
	const [x0, y0, x1, y1] = [8, 12, 668, 484];
	const body = roundRect(x0, y0, x1, y1, 48, 10);
	const band = roundRect(x0 + 4, y0 + 4, x1 - 4, y1 - 4, 44, 10);
	const screen = roundRect(21, 25, 655, 471, 35, 10);
	loop(s, body, 2.1);
	loop(s, band, 1);
	loop(s, screen, 1.1);
	// The hinge cover shows at the middle of the top and bottom edges.
	for (const [ya, yb] of [[y0 - 2, y0 + 5], [y1 - 5, y1 + 2]]) {
		loop(s, roundRect(316, ya, 360, yb, 2, 3), 1.2);
		for (const x of [332, 344]) draw(s, [[x, ya + 1], [x, yb - 1]], 0.7);
		shade(s, [[317, ya + 1], [359, ya + 1], [359, yb - 1], [317, yb - 1]], -0.9, 1.3);
	}
	for (const x of [70, 272, 397, 602]) draw(s, [[x, y0], [x, y0 + 4]], 0.8);
	for (const x of [120, 219, 450, 549]) draw(s, [[x, y1 - 4], [x, y1]], 0.8);
	for (const y of [73, 423]) for (const x of [x0, x1 - 4]) draw(s, [[x, y], [x + 4, y]], 0.8);
	// Volume on the top edge over the right half, the Touch ID side button on the right edge.
	for (const [a, b] of [[485, 528], [539, 578]]) loop(s, roundRect(a, y0 - 5, b, y0 + 1, 2.5, 3), 1.1);
	loop(s, roundRect(x1 - 1, 147, x1 + 5, 218, 2.5, 3), 1.1);
	if (crease) draw(s, [[338, 40], [338.4, 250], [338, 456]], 0.3);
	// The screen is the page's own paper, so the phone's inside reads as the page.
	return finish(s, '0 0 680 492', [screen], '', [band, reversed(screen)]).replace('.p{fill:oklch(.23 .012 90)}', '.p{fill:oklch(.19 .012 90)}');
}

// The open phone's two halves, cut at the hinge for the fold: the left 338 wide, the right 342.
const half = (side: 'left' | 'right') => phone(false).replace('viewBox="0 0 680 492"', side === 'left' ? 'viewBox="0 0 338 492"' : 'viewBox="338 0 342 492"');

// An outline with its hinge on the left: small corners there, the big ones on the free edge.
const slab = (x0: number, y0: number, x1: number, y1: number, hinge: number, free: number): P[] => [
	...arc(x1 - free, y0 + free, free, free, 270, 360, 10),
	...arc(x1 - free, y1 - free, free, free, 0, 90, 10),
	...arc(x0 + hinge, y1 - hinge, hinge, hinge, 90, 180, 4),
	...arc(x0 + hinge, y0 + hinge, hinge, hinge, 180, 270, 4),
];

// Fills beyond paper and shadow: the frame band's polished side and the cover's glass, each in both themes.
const TONES = '<style>.t{fill:oklch(.84 .02 80)}.g{fill:#24211d}.gl{fill:oklch(.914 .033 79);opacity:.16}@media(prefers-color-scheme:dark){.t{fill:oklch(.34 .012 90)}.g{fill:oklch(.15 .006 90)}.gl{fill:#ebe2cc;opacity:.08}}</style>';
const toned = (drawing: string, under: string) => drawing.replace('<style>', `${TONES}<style>`).replace('<path class="h"', `${under}<path class="h"`);
const fill = (cls: string, shapes: P[][]) => `<path class="${cls}" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
const cut = (drawing: string, side: 'left' | 'right') => drawing.replace('viewBox="0 0 680 492"', side === 'left' ? 'viewBox="0 0 338 492"' : 'viewBox="338 0 342 492"');

// The left half's outside, 338 x 492, as it is seen shut: the frame band, a black bezel, the cover screen's dark glass with its camera hole near the top of the free edge, the hinge on the left.
function cover(): string {
	const s = sheet(7131);
	const body = slab(1, 12, 330, 484, 2, 48);
	const bezel = slab(6, 17, 325, 479, 2, 43);
	const glass = slab(12, 23, 319, 473, 9, 37);
	const hole = ellipse(290, 47, 6.5, 6.5, 18);
	loop(s, body, 2.1);
	loop(s, bezel, 1.1);
	loop(s, hole, 1);
	dot(s, 290, 47, 3.2);
	for (const y of [73, 423]) draw(s, [[326, y], [330, y]], 0.8);
	const sheen: P[] = [[40, 23], [120, 23], [12, 160], [12, 92]];
	return toned(finish(s, '0 0 338 492', [body], '', [bezel]), fill('g', [glass, reversed(hole)]) + fill('gl', [sheen]));
}

// One slice of the open phone's slab, 5.2 mm deep in all; the docs host stacks them behind each half so its side shows the half's own outline, rounded corners and frame band. The back slice repeats the front outline stroke for stroke.
function layer(kind: 'fill' | 'shine' | 'back'): string {
	const s = sheet(kind === 'shine' ? 7123 : 7111);
	const body = roundRect(8, 12, 668, 484, 48, 10);
	if (kind === 'back') loop(s, body, 2.1);
	if (kind === 'shine') loop(s, roundRect(8, 12, 668, 484, 48, 10), 0.6);
	return toned(svg(s, '0 0 680 492').replace('<path class="i"', kind === 'shine' ? '<path class="i" opacity=".55"' : '<path class="i"'), fill('t', [body]));
}

// A slice of the hinge's spine, 21 x 492: copies turned between the two halves make the rounded back of the fold.
function spine(): string {
	const s = sheet(7161);
	draw(s, [[0, 12], [21, 12]], 2.1);
	draw(s, [[0, 484], [21, 484]], 2.1);
	draw(s, [[20.4, 16], [20.6, 250], [20.4, 480]], 0.5);
	return toned(svg(s, '0 0 21 492'), fill('t', [[[0, 12], [21, 12], [21, 484], [0, 484]]]));
}

// Each app's own window on its half of the inner screen, 317 x 446: a rounded ink frame kept off the bezel and further off the crease.
function appWindow(side: 'left' | 'right'): string {
	const s = sheet(side === 'left' ? 7181 : 7187);
	const [x0, x1] = side === 'left' ? [8, 303] : [14, 309];
	loop(s, roundRect(x0, 11, x1, 435, 24, 8), 1.4);
	return svg(s, '0 0 317 446');
}

// The slider's two ends: the phone shut, 40 x 56, and open flat, 76 x 56.
function icon(kind: 'shut' | 'open'): string {
	const s = sheet(kind === 'shut' ? 7171 : 7191);
	if (kind === 'shut') {
		const body = slab(3, 3, 37, 53, 2.5, 8);
		const glass = slab(6.5, 6.5, 33.5, 49.5, 1.5, 5.5);
		loop(s, body, 2.4);
		dot(s, 29, 11, 1.4);
		return finish(s, '0 0 40 56', [body], '', [glass]);
	}
	const body = roundRect(3, 3, 73, 53, 8, 6);
	const screen = roundRect(7, 7, 69, 49, 5, 6);
	loop(s, body, 2.4);
	loop(s, screen, 1.2);
	draw(s, [[38, 9], [38, 47]], 0.8);
	return finish(s, '0 0 76 56', [screen], '', [body, reversed(screen)]);
}

// The phone shut, seen from behind, 352 x 488: the wide camera bar with two lenses in the top corner, the hinge down the right edge.
function back(): string {
	const s = sheet(7171);
	const [x0, y0, x1, y1] = [8, 12, 344, 484];
	const outline: P[] = [
		...arc(x1 - 10, y0 + 10, 10, 10, 270, 360, 4),
		...arc(x1 - 10, y1 - 10, 10, 10, 0, 90, 4),
		...arc(x0 + 48, y1 - 48, 48, 48, 90, 180, 10),
		...arc(x0 + 48, y0 + 48, 48, 48, 180, 270, 10),
	];
	loop(s, outline, 4);
	draw(s, [[x1 - 10, y0 + 3], [x1 - 10, y1 - 3]], 2.2);
	shade(s, [[x1 - 9, y0 + 8], [x1 - 1, y0 + 8], [x1 - 1, y1 - 8], [x1 - 9, y1 - 8]], -0.9, 3);
	for (const [a, b] of [[87, 126], [140, 180]]) loop(s, roundRect(a, y0 - 7, b, y0 + 1, 3, 3), 2.2);
	loop(s, roundRect(x0 - 7, 136, x0 + 1, 208, 3, 3), 2.2);
	const bar = roundRect(20, 23, 244, 105, 41, 10);
	loop(s, bar, 3.4);
	const glass: P[][] = [];
	for (const cx of [59, 131]) {
		loop(s, ellipse(cx, 64, 31, 31, 36), 3);
		loop(s, ellipse(cx, 64, 25, 25, 32), 1.8);
		glass.push(ellipse(cx, 64, 20, 20, 30), reversed(ellipse(cx - 7, 57, 5, 4, 12)));
	}
	loop(s, roundRect(189, 41, 205, 50, 4, 3), 2);
	loop(s, ellipse(197, 81, 8, 8, 14), 2);
	dot(s, 197, 81, 3);
	return finish(s, '0 0 352 488', [outline], '', glass);
}

// The mill's body, 80 x 170, its crown sits on the rim at y 2.
function mill(): string {
	const s = sheet(7201);
	const side: P[] = smooth([[58, 2], [57, 9], [51, 17], [50, 30], [56, 48], [63, 70], [64, 92], [58, 116], [51, 132], [53, 146], [60, 157], [62, 166]]);
	const body: P[] = mirror(side, 40);
	dab(s, body, WOOD);
	const marks = onAccent(s, () => {
		loop(s, body, 1.7);
		draw(s, arc(40, 17, 11, 2.2, 15, 165, 10), 0.9);
		draw(s, arc(40, 132, 11.5, 2.2, 15, 165, 10), 0.9);
		draw(s, arc(40, 166, 22, 2.6, 190, 350, 12), 0.8);
		shade(s, smooth([[50, 20], [55, 46], [60, 70], [60, 94], [55, 116], [49, 130], [44, 130], [48, 112], [52, 92], [52, 70], [48, 46], [45, 20]], true, 4), -0.9, 2.2);
		shade(s, [[52, 136], [58, 152], [58, 164], [48, 164], [48, 140]], -0.9, 2);
		draw(s, [[26, 60], [24, 80], [25, 100]], 0.6);
		draw(s, [[30, 150], [28, 160]], 0.5);
	});
	return finish(s, '0 0 80 170', [], marks);
}

// The crown, eight frames of 60 x 44 side by side; each turns its ridges an eighth of the way to the next ridge.
function crown(): string {
	const FRAMES = 8;
	const RIDGES = 12;
	let all = '';
	for (let f = 0; f < FRAMES; f++) {
		const s = sheet(7301 + f * 17);
		const side: P[] = smooth([[51, 43], [52, 32], [48, 21], [39, 15], [30, 14]]);
		const dome: P[] = mirror(side.slice(0, -1), 30);
		const nut = ellipse(30, 8, 6, 5.5, 18);
		dab(s, dome, PINK);
		dab(s, nut, PINK);
		const marks = onAccent(s, () => {
			loop(s, dome, 1.6);
			loop(s, nut, 1.2);
			for (let k = 0; k < RIDGES; k++) {
				const theta = ((k + f / FRAMES) / RIDGES) * Math.PI * 2;
				if (Math.cos(theta) < 0.12) continue;
				const sin = Math.sin(theta);
				draw(s, [[30 + sin * 19.5, 41], [30 + sin * 15, 27], [30 + sin * 9, 18]], 0.75);
			}
			shade(s, [[44, 22], [50, 32], [50, 42], [43, 42], [43, 30]], -0.9, 1.8);
			draw(s, arc(30, 8, 3, 3, 200, 290, 5), 0.5);
		});
		all += `<g transform="translate(${f * 60} 0)">${finish(s, '0 0 60 44', [], marks).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`;
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAMES * 60} 44">${all}</svg>`;
}

// A pinch of ground pepper, 30 x 24, in the page's ink.
function pepper(seed: number): string {
	const s = sheet(seed);
	const spots: P[] = [[6, 8], [12, 4], [17, 11], [24, 7], [9, 16], [15, 19], [22, 17], [27, 13], [4, 13], [19, 3]];
	spots.forEach(([x, y], i) => dot(s, x + ((seed + i * 7) % 3) - 1, y + ((seed + i * 5) % 3) - 1, i % 3 === 0 ? 2.1 : 1.5));
	return svg(s, '0 0 30 24');
}

// The baby elephant, sitting, 200 x 220; its trunk and eyes are their own drawings on the same grid.
function elephant(): string {
	const s = sheet(7401);
	const head = smooth([[100, 50], [128, 56], [145, 78], [146, 102], [134, 122], [116, 130], [84, 130], [66, 122], [54, 102], [55, 78], [72, 56]], true);
	const torso = smooth([[64, 128], [100, 118], [136, 128], [152, 160], [150, 192], [134, 206], [66, 206], [50, 192], [48, 160]], true);
	const earL = smooth([[62, 70], [44, 54], [18, 58], [8, 84], [14, 116], [32, 136], [52, 134], [62, 116]]);
	const earR = earL.map(([x, y]): P => [200 - x, y]);
	const feet = [roundRect(70, 176, 94, 210, 8, 4), roundRect(106, 176, 130, 210, 8, 4)];
	const backFeet = [ellipse(56, 202, 17, 9, 18), ellipse(144, 202, 17, 9, 18)];
	for (const ear of [earL, earR]) dab(s, ear, GREY);
	for (const foot of backFeet) dab(s, foot, GREY);
	dab(s, torso, GREY);
	for (const foot of feet) dab(s, foot, GREY);
	dab(s, head, GREY);
	for (const inner of [smooth([[56, 76], [40, 64], [22, 70], [18, 94], [26, 118], [42, 126], [54, 112]]), smooth([[144, 76], [160, 64], [178, 70], [182, 94], [174, 118], [158, 126], [146, 112]])]) dab(s, inner, GREY_DEEP);
	const marks = onAccent(s, () => {
		draw(s, earL, 1.6);
		draw(s, earR, 1.6);
		draw(s, arc(56, 202, 17, 9, 60, 250, 14), 1.4);
		draw(s, arc(144, 202, 17, 9, 290, 480, 14), 1.4);
		draw(s, smooth([[134, 124], [152, 160], [150, 192], [134, 206], [66, 206], [50, 192], [48, 160], [66, 124]]), 1.7);
		for (const foot of feet) loop(s, foot, 1.5);
		for (const [x] of [[70], [106]] as P[]) for (const dx of [5, 12, 19]) draw(s, arc(x + dx, 208, 3, 2.4, 190, 350, 6), 0.7);
		for (const [x] of [[44], [132]] as P[]) for (const dx of [6, 12, 18]) draw(s, arc(x + dx, 208, 2.6, 2, 190, 350, 6), 0.6);
		loop(s, head, 1.8);
		draw(s, arc(100, 158, 22, 16, 200, 340, 10), 0.6);
		shade(s, smooth([[136, 132], [150, 162], [148, 190], [138, 200], [130, 196], [140, 172], [134, 140]], true, 3), -0.9, 2.4);
		shade(s, smooth([[140, 90], [144, 104], [134, 120], [124, 126], [132, 110], [136, 96]], true, 3), -0.9, 2.4);
		for (const x of [74, 126]) draw(s, arc(x, 108, 6, 3, 20, 160, 6), 0.7);
		draw(s, [[88, 64], [100, 61], [112, 64]], 0.6);
	});
	return finish(s, '0 0 200 220', [], marks);
}

const EYES: Record<'open' | 'shut', (s: Sheet) => void> = {
	open: (s) => {
		for (const x of [82, 118]) {
			dot(s, x, 88, 3.6);
			draw(s, arc(x, 80, 6, 2.5, 200, 340, 6), 0.8);
		}
	},
	shut: (s) => {
		draw(s, [[76, 84], [86, 88], [77, 93]], 1.4);
		draw(s, [[124, 84], [114, 88], [123, 93]], 1.4);
		for (const x of [74, 126]) draw(s, arc(x, 79, 6, 2, 200, 340, 6), 0.8);
	},
};

function eyes(kind: 'open' | 'shut'): string {
	const s = sheet(7501);
	const marks = onAccent(s, () => EYES[kind](s));
	return finish(s, '0 0 200 220', [], marks);
}

// A trunk along a centre line, thick at the face and thin at the tip, its wrinkles across it.
function trunkAlong(s: Sheet, centre: P[], from: number, to: number, flare = 0): { marks: string; shape: P[] } {
	const line = smooth(centre, false, 10);
	const n = line.length;
	const left: P[] = [];
	const right: P[] = [];
	const across: [P, P][] = [];
	line.forEach((p, i) => {
		const q = line[Math.min(n - 1, i + 1)]!;
		const o = line[Math.max(0, i - 1)]!;
		const [dx, dy] = [q[0] - o[0], q[1] - o[1]];
		const len = Math.hypot(dx, dy) || 1;
		const t = i / (n - 1);
		const w = from + (to - from) * t + (t > 0.9 ? flare * ((t - 0.9) / 0.1) : 0);
		const [nx, ny] = [(-dy / len) * w, (dx / len) * w];
		left.push([p[0] + nx, p[1] + ny]);
		right.push([p[0] - nx, p[1] - ny]);
		if (i % 9 === 4 && t > 0.12 && t < 0.86) across.push([[p[0] + nx * 0.8, p[1] + ny * 0.8], [p[0] - nx * 0.8, p[1] - ny * 0.8]]);
	});
	const shape = [...left, ...right.reverse()];
	const tip = line[n - 1]!;
	const before = line[n - 4]!;
	const angle = (Math.atan2(tip[1] - before[1], tip[0] - before[0]) * 180) / Math.PI;
	const rim = (to + flare) * 1;
	dab(s, shape, GREY);
	const marks = onAccent(s, () => {
		draw(s, left, 1.6);
		draw(s, [...right].reverse(), 1.6);
		for (const [a, b] of across) draw(s, [a, [(a[0] + b[0]) / 2 + 1, (a[1] + b[1]) / 2 + 1], b], 0.6);
		const rx = rim * 0.45;
		const nostril = Array.from({ length: 14 }, (_, i): P => {
			const a = (i / 14) * Math.PI * 2;
			const [cx, cy] = [Math.cos(a) * rx, Math.sin(a) * rim];
			const r = (angle * Math.PI) / 180;
			return [tip[0] + cx * Math.cos(r) - cy * Math.sin(r), tip[1] + cx * Math.sin(r) + cy * Math.cos(r)];
		});
		loop(s, nostril, 1.2);
	});
	return { marks, shape };
}

// At rest the trunk hangs from the face and curls up to the left, its tip toward the hinge.
function trunk(kind: 'rest' | 'blast'): string {
	const s = sheet(kind === 'rest' ? 7601 : 7651);
	const centre: P[] =
		kind === 'rest'
			? [[100, 112], [99, 132], [93, 150], [80, 160], [64, 158], [52, 148], [46, 134]]
			: [[100, 112], [94, 126], [78, 130], [56, 122], [34, 112], [16, 102]];
	const { marks, shape } = trunkAlong(s, centre, 12, 6, kind === 'blast' ? 5 : 0);
	let blast = '';
	if (kind === 'blast') {
		const b = sheet(7671);
		for (const [dy, len] of [[-14, 12], [-4, 14], [6, 12], [16, 9]] as P[]) draw(b, [[8, 100 + dy * 0.6], [8 - len, 100 + dy]], 1.1);
		blast = `<g class="spray">${svg(b, '0 0 200 220').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`;
	}
	return finish(s, '0 0 200 220', [shape], marks).replace('</svg>', `${blast}</svg>`);
}

// The speech bubbles: a spiky one for the sneeze and a round one for the wind-up.
function bubble(kind: 'achoo' | 'ah'): string {
	const s = sheet(kind === 'achoo' ? 7701 : 7751);
	let shape: P[];
	if (kind === 'achoo') {
		shape = Array.from({ length: 28 }, (_, i): P => {
			const a = (i / 28) * Math.PI * 2;
			const r = i % 2 === 0 ? 1 : 0.8;
			return [70 + Math.cos(a) * 64 * r, 34 + Math.sin(a) * 28 * r];
		});
	} else {
		shape = [...smooth([[14, 30], [6, 18], [16, 6], [40, 4], [56, 14], [52, 28], [36, 32]], false, 6), [24, 32], [30, 44], [18, 32]];
	}
	dab(s, shape, kind === 'achoo' ? YELLOW : '#f3ead9');
	const marks = onAccent(s, () => loop(s, shape, 1.4));
	return finish(s, kind === 'achoo' ? '0 0 140 68' : '0 0 62 46', [], marks);
}

write('shared-fold-phone', phone());
write('shared-fold-back', back());
for (const side of ['left', 'right'] as const) write(`shared-fold-inner-${side}`, half(side));
write('shared-fold-cover', cover());
for (const kind of ['fill', 'shine', 'back'] as const) for (const side of ['left', 'right'] as const) write(`shared-fold-layer-${kind}-${side}`, cut(layer(kind), side));
write('shared-fold-spine', spine());
for (const side of ['left', 'right'] as const) write(`shared-fold-window-${side}`, appWindow(side));
for (const kind of ['shut', 'open'] as const) write(`shared-fold-icon-${kind}`, icon(kind));
write('shared-fold-mill', mill());
write('shared-fold-crown', crown());
for (const n of [1, 2, 3]) write(`shared-fold-pepper-${n}`, pepper(7800 + n * 11));
write('shared-fold-elephant', elephant());
for (const kind of ['open', 'shut'] as const) write(`shared-fold-eyes-${kind}`, eyes(kind));
for (const kind of ['rest', 'blast'] as const) write(`shared-fold-trunk-${kind}`, trunk(kind));
for (const kind of ['achoo', 'ah'] as const) write(`shared-fold-${kind}`, bubble(kind));
