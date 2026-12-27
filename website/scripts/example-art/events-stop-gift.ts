// Drawings for the Events "stop a click reaching the parent" sample: a wrapped gift, its lid and bow, the gift tag, and the duck inside.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const PAPER = '<style>.p{fill:oklch(.914 .033 79)}.d{fill:#2d2a24;opacity:.82}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.d{fill:#000;opacity:.5}}</style>';
const filled = (s: Sheet, box: string, shapes: P[][], dark: P[][] = []) => {
	const fill = `<path class="p" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
	const deep = dark.length ? `<path class="d" d="${dark.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, box).replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}${deep}`);
};

// The box, front face x 40..150 and y 140..230; its side recedes by (30, -15).
const X0 = 40;
const X1 = 150;
const TOP = 140;
const FOOT = 230;
const DEPTH: P = [30, -15];
const MID = (X0 + X1) / 2;
const BAND = 8;
const CROSS = 185;

const quad = (a: P, b: P, c: P, d: P): P[] => [a, b, c, d];
const at = ([x, y]: P, dx = 0, dy = 0): P => [x + dx, y + dy];
const back = (p: P): P => at(p, DEPTH[0], DEPTH[1]);
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// The inside of the open box: drawn under everything, so the duck can stand in it.
function inside(): string {
	const s = sheet(5101);
	const a: P = [X0, TOP];
	const b: P = [X1, TOP];
	const opening = quad(a, back(a), back(b), b);
	const wall = quad(back(a), back(b), at(back(b), 0, 14), at(back(a), 4, 14));
	shade(s, [[X0 - 6, FOOT], [X1, FOOT], [X1 + DEPTH[0] + 8, FOOT + DEPTH[1]], [X1 + DEPTH[0] + 14, FOOT - 6], [X1 + 8, FOOT + 9], [X0 - 2, FOOT + 9]], -0.9, 2.2);
	shade(s, opening, -0.9, 2.2);
	shade(s, wall, 0.6, 2.6);
	draw(s, [at(back(a), 0, 0.5), at(back(a), 3, 14), at(back(b), -2, 14)], 0.8);
	loop(s, opening, 1.6);
	return filled(s, '0 0 200 244', [], [opening]);
}

// The box itself: front and side, wrapped in pink with a yellow ribbon crossing in front.
function front(): string {
	const s = sheet(5131);
	const face = roundRect(X0, TOP, X1, FOOT, 2);
	const side = quad([X1, TOP], back([X1, TOP]), back([X1, FOOT]), [X1, FOOT]);
	const down = quad([MID - BAND, TOP], [MID + BAND, TOP], [MID + BAND, FOOT], [MID - BAND, FOOT]);
	const across = quad([X0, CROSS - 7], [X1, CROSS - 7], [X1, CROSS + 7], [X0, CROSS + 7]);
	const round = quad([X1, CROSS - 7], back([X1, CROSS - 7]), back([X1, CROSS + 7]), [X1, CROSS + 7]);
	dab(s, face, PINK);
	dab(s, side, PINK);
	for (const ribbon of [down, across, round]) dab(s, ribbon, YELLOW);
	shade(s, side, -0.9, 1.8);
	shade(s, side, 0.6, 2.6);
	shade(s, quad([X1 - 7, TOP + 2], [X1 - 1, TOP + 2], [X1 - 1, FOOT - 1], [X1 - 7, FOOT - 1]), -0.9, 2.4);
	loop(s, face, 2.2);
	loop(s, side, 1.9);
	for (const x of [MID - BAND, MID + BAND]) draw(s, [[x, TOP + 1], [x + 0.4, FOOT - 1]], 1.2);
	for (const y of [CROSS - 7, CROSS + 7]) {
		draw(s, [[X0 + 1, y], [MID - BAND, y]], 1.2);
		draw(s, [[MID + BAND, y], [X1, y]], 1.2);
		draw(s, [[X1, y], back([X1, y])], 1.1);
	}
	// The knot where the ribbons cross, which the tag's string is tied to.
	loop(s, roundRect(MID - 5, CROSS - 5, MID + 5, CROSS + 5, 2), 1.4);
	draw(s, [[MID + 3, CROSS + 2], [MID + 9, CROSS + 9], [MID + 16, CROSS + 15], [MID + 21, CROSS + 22]], 0.9);
	// A few creases in the paper.
	draw(s, [[X0 + 8, TOP + 12], [X0 + 16, TOP + 9]], 0.6);
	draw(s, [[X0 + 12, FOOT - 14], [X0 + 22, FOOT - 18]], 0.6);
	draw(s, [[X1 - 30, TOP + 20], [X1 - 22, TOP + 24]], 0.6);
	const fill = `<path class="p" d="${pathOf(face, true)}${pathOf(side, true)}"/>`;
	return svg(s, '36 118 148 118').replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}`);
}

// The lid, a shallow box a little wider than the box, with the ribbon over it and a bow on top.
function lid(): string {
	const s = sheet(5161);
	const lip = 4;
	const a: P = [X0 - lip, TOP - 2];
	const b: P = [X1 + lip, TOP - 2];
	const top = quad(a, back(a), back(b), b);
	const face = quad(a, b, at(b, 0, 12), at(a, 0, 12));
	const side = quad(b, back(b), at(back(b), 0, 12), at(b, 0, 12));
	const onTop = (u: number, v: number): P => lerp(lerp(a, b, u), lerp(back(a), back(b), u), v);
	const u0 = (MID - BAND - a[0]) / (b[0] - a[0]);
	const u1 = (MID + BAND - a[0]) / (b[0] - a[0]);
	const down = quad(onTop(u0, 0), onTop(u0, 1), onTop(u1, 1), onTop(u1, 0));
	const across = quad(onTop(0, 0.38), onTop(1, 0.38), onTop(1, 0.62), onTop(0, 0.62));
	const downFace = quad(onTop(u0, 0), onTop(u1, 0), at(onTop(u1, 0), 0, 12), at(onTop(u0, 0), 0, 12));
	const acrossSide = quad(onTop(1, 0.38), onTop(1, 0.62), at(onTop(1, 0.62), 0, 12), at(onTop(1, 0.38), 0, 12));
	for (const shape of [top, face, side]) dab(s, shape, PINK);
	for (const ribbon of [down, across, downFace, acrossSide]) dab(s, ribbon, YELLOW);
	shade(s, side, -0.9, 1.6);
	shade(s, side, 0.6, 2.4);
	shade(s, quad(at(a, 1, 9), at(b, -1, 9), at(b, -1, 11.5), at(a, 1, 11.5)), -0.9, 1.4);
	loop(s, top, 1.7);
	loop(s, face, 2);
	loop(s, side, 1.8);
	for (const [p, q] of [[down[0], down[1]], [down[3], down[2]], [across[0], across[1]], [across[3], across[2]]] as [P, P][]) draw(s, [p, q], 1);
	for (const [p, q] of [[downFace[0], downFace[3]], [downFace[1], downFace[2]], [acrossSide[0], acrossSide[3]], [acrossSide[1], acrossSide[2]]] as [P, P][]) draw(s, [p, q], 1.1);

	// The bow: two loops, a knot and two tails, all in ribbon.
	const [kx, ky] = onTop((MID + DEPTH[0] / 2 - a[0]) / (b[0] - a[0]), 0.5);
	const left: P[] = [[kx - 2, ky - 2], [kx - 14, ky - 14], [kx - 27, ky - 22], [kx - 31, ky - 13], [kx - 22, ky - 4], [kx - 4, ky + 1]];
	const right: P[] = [[kx + 2, ky - 2], [kx + 12, ky - 17], [kx + 24, ky - 27], [kx + 30, ky - 17], [kx + 22, ky - 6], [kx + 4, ky + 1]];
	const tails: P[][] = [
		[[kx - 3, ky + 2], [kx - 12, ky + 9], [kx - 15, ky + 15], [kx - 9, ky + 13], [kx - 7, ky + 16], [kx + 1, ky + 3]],
		[[kx + 3, ky + 2], [kx + 9, ky + 11], [kx + 16, ky + 13], [kx + 13, ky + 7], [kx + 17, ky + 4], [kx + 4, ky]],
	];
	const knot = roundRect(kx - 5, ky - 5, kx + 5, ky + 4, 2.5);
	for (const shape of [left, right, ...tails, knot]) dab(s, shape, YELLOW);
	for (const shape of [...tails, left, right, knot]) loop(s, shape, 1.5);
	draw(s, [[kx - 7, ky - 3], [kx - 20, ky - 13]], 0.7);
	draw(s, [[kx + 7, ky - 4], [kx + 19, ky - 16]], 0.7);
	shade(s, [[kx - 24, ky - 6], [kx - 30, ky - 13], [kx - 26, ky - 20], [kx - 18, ky - 9]], -0.9, 1.5);
	const fill = `<path class="p" d="${[top, face, side, left, right, ...tails, knot].map((pts) => pathOf(pts, true)).join('')}"/>`;
	return svg(s, '32 88 156 66').replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}`);
}

// A luggage-style tag: a card with its left corners clipped and a ringed hole the string runs through.
function tag(): string {
	const s = sheet(5201);
	const card: P[] = [[12, 3], [58, 3], [58, 39], [12, 39], [2, 29], [2, 13]];
	shade(s, [[14, 39], [58, 39], [59, 42], [15, 42]], -0.9, 1.2);
	loop(s, card, 1.6);
	loop(s, ellipse(9, 21, 2.4, 2.4, 12), 1);
	loop(s, ellipse(9, 21, 4.4, 4.4, 14), 0.7);
	dab(s, ellipse(9, 21, 4.6, 4.6, 12), PINK);
	return filled(s, '0 0 60 44', [card]);
}

// The rubber duck that lives in the box, looking up and out.
function duck(): string {
	const s = sheet(5231);
	const body: P[] = [[8, 44], [10, 36], [20, 32], [33, 35], [44, 30], [52, 26], [54, 34], [50, 46], [40, 55], [22, 57], [11, 53]];
	const head = ellipse(23, 22, 11, 10.5, 20);
	const beak: P[] = [[12, 22], [3, 21], [1, 25], [5, 27], [12, 27]];
	dab(s, body, YELLOW);
	dab(s, head, YELLOW);
	dab(s, beak, PINK);
	shade(s, [[30, 50], [44, 44], [50, 38], [50, 46], [40, 55], [24, 57]], -0.9, 1.7);
	loop(s, body, 1.8);
	loop(s, head, 1.7);
	loop(s, beak, 1.3);
	draw(s, [[2, 24.5], [10, 24.5]], 0.7);
	dot(s, 18, 19, 1.6);
	draw(s, arc(18, 15, 3.4, 1.6, 200, 330, 6), 0.8);
	draw(s, [[22, 42], [30, 46], [40, 44], [44, 38], [36, 37], [28, 40]], 1.2);
	draw(s, [[30, 11], [33, 6], [29, 7]], 0.9);
	return filled(s, '0 0 58 60', [body, head, beak]);
}

// The speech bubble the duck says its line in.
function bubble(): string {
	const s = sheet(5261);
	const edge: P[] = [...arc(36, 16, 32, 13, 140, 400, 26), ...arc(36, 16, 32, 13, 40, 115, 6), [2, 38]];
	loop(s, edge, 1.5);
	return filled(s, '0 0 72 40', [edge]);
}

write('events-stop-inside', inside());
write('events-stop-box', front());
write('events-stop-lid', lid());
write('events-stop-tag', tag());
write('events-stop-duck', duck());
write('events-stop-bubble', bubble());
