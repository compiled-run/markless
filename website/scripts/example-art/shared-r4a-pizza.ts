// A tiny pizzeria's ordering app for the Shared "pages" round 4a: three 160 x 120 screens (the kitchen, the checkout, the map), the pizza, its toppings and their tubs, the oven, the box and the scooter.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-r4a-pizza.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, frames, part } from './shared-kit.ts';

const W = 160;
const H = 120;
const WOOD = '#c99a6a';
const TILE = '#e3eef4';
const DOUGH = '#f0cf8e';
const SAUCE = '#e07a6a';
const CHEESE = '#f7e08a';
const MUSH = '#d9c7a8';
const OLIVE = '#4a475f';
const BASIL = '#8fc07a';
const CARD = '#c9a77c';
const STEEL = '#c7c2cf';
const ROAD = '#e8e2d2';

function scene(s: Sheet, x: number, i: number) {
	let m = '';
	if (i === 0) {
		for (let k = 0; k < 6; k++) draw(s, [[x, 8 + k * 7], [x + W, 8.3 + k * 7]], 0.3);
		m += part(s, () => {
			const shelf = box(x + 4, 34, x + 112, 38);
			dab(s, shelf, WOOD);
			loop(s, shelf, 1);
			const counter = box(x, 96, x + W, H);
			dab(s, counter, WOOD);
			loop(s, counter, 1.2);
			const board = ellipse(x + 62, 80, 36, 15, 24);
			dab(s, board, '#e0b07c');
			loop(s, board, 1);
		});
		shade(s, box(x, 97, x + W, H), 0.5, 4);
	}
	if (i === 1) {
		m += part(s, () => {
			const counter = box(x, 92, x + W, H);
			dab(s, counter, WOOD);
			loop(s, counter, 1.2);
			const sign = box(x + 112, 12, x + 152, 30);
			dab(s, sign, YELLOW);
			loop(s, sign, 1);
		});
		draw(s, [[x + 120, 18], [x + 144, 18]], 0.8);
		draw(s, [[x + 120, 24], [x + 138, 24]], 0.8);
		shade(s, box(x, 93, x + W, H), 0.5, 4);
	}
	if (i === 2) {
		m += part(s, () => {
			for (const [bx, by, bw, bh, c] of [[8, 10, 30, 22, GREEN], [96, 8, 24, 18, BLUE], [118, 64, 32, 24, GREEN], [44, 78, 26, 20, BLUE]] as const) {
				const block = box(x + bx, by, x + bx + bw, by + bh);
				dab(s, block, c);
				loop(s, block, 0.9);
			}
			const road: P[] = [[x, 100], [x + 40, 100], [x + 52, 56], [x + 110, 50], [x + 118, 30], [x + W, 30], [x + W, 40], [x + 124, 40], [x + 116, 60], [x + 60, 66], [x + 48, 110], [x, 110]];
			dab(s, road, ROAD);
			loop(s, road, 1);
			const shop = box(x + 2, 82, x + 18, 98);
			dab(s, shop, RED);
			loop(s, shop, 1);
			const home: P[] = [[x + 140, 28], [x + 140, 16], [x + 148, 8], [x + 156, 16], [x + 156, 28]];
			dab(s, home, YELLOW);
			loop(s, home, 1);
		});
		for (let k = 0; k < 7; k++) draw(s, [[x + 6 + k * 6, 105], [x + 9 + k * 6, 105]], 0.6);
	}
	return m;
}

const screens = sheet(93001);
let marks = '';
for (let i = 0; i < 3; i++) marks += scene(screens, i * W, i);
write('pizza-screens', finish(screens, `0 0 ${3 * W} ${H}`, [], marks));

// Sprites are drawn at twice their size, so the pen stays fine.
function big(s: Sheet, x0: number) {
	const sc = (pts: P[]) => pts.map(([px, py]) => [x0 + px * 2, py * 2] as P);
	return {
		dab: (pts: P[], c: string) => dab(s, sc(pts), c),
		loop: (pts: P[], w?: number) => loop(s, sc(pts), w),
		draw: (pts: P[], w?: number) => draw(s, sc(pts), w),
		dot: (px: number, py: number, r = 1) => dot(s, x0 + px * 2, py * 2, r * 1.4),
	};
}
type Pen = ReturnType<typeof big>;

// The pizza, 60 across: crust, sauce, cheese.
write(
	'pizza-base',
	frames(93101, 120, 120, 1, (s, x) =>
		part(s, () => {
			const g = big(s, x);
			const crust = ellipse(30, 30, 29, 29, 36);
			g.dab(crust, DOUGH);
			g.loop(crust, 1.3);
			const sauce = ellipse(30, 30, 24, 24, 30);
			g.dab(sauce, SAUCE);
			g.loop(sauce, 0.7);
			for (const [cx, cy, r] of [[22, 22, 8], [38, 24, 7], [30, 38, 9], [20, 36, 5], [40, 38, 5]] as const) {
				const melt = ellipse(cx, cy, r, r * 0.8, 14);
				g.dab(melt, CHEESE);
			}
		}),
	),
);

// One topping, 10 across: pepperoni, mushroom, olive, basil.
function bit(g: Pen, cx: number, cy: number, i: number, k = 1) {
	if (i === 0) {
		const slice = ellipse(cx, cy, 4.2 * k, 4.2 * k, 16);
		g.dab(slice, '#c4554a');
		g.loop(slice, 0.8);
		for (const [dx, dy] of [[-1.5, -1], [1.5, 0.5], [-0.5, 2]] as P[]) g.dot(cx + dx * k, cy + dy * k, 0.45);
	}
	if (i === 1) {
		const cap: P[] = [...arc(cx, cy, 4.5 * k, 3.5 * k, 180, 360, 12), [cx + 4.5 * k, cy]];
		g.dab(cap, MUSH);
		g.loop(cap, 0.8);
		const stem = box(cx - 1.4 * k, cy, cx + 1.4 * k, cy + 3.2 * k);
		g.dab(stem, MUSH);
		g.loop(stem, 0.6);
	}
	if (i === 2) {
		const ring = ellipse(cx, cy, 3.2 * k, 2.8 * k, 14);
		g.dab(ring, OLIVE);
		g.loop(ring, 0.8);
		const hole = ellipse(cx, cy, 1.2 * k, 1 * k, 10);
		g.dab(hole, SAUCE);
	}
	if (i === 3) {
		const leaf: P[] = [[cx - 4 * k, cy + 2 * k], [cx - 1 * k, cy - 3 * k], [cx + 4 * k, cy - 2 * k], [cx + 1 * k, cy + 3 * k]];
		g.dab(leaf, BASIL);
		g.loop(leaf, 0.8);
		g.draw([[cx - 3 * k, cy + 1.5 * k], [cx + 3 * k, cy - 1.5 * k]], 0.5);
	}
}
write('pizza-bits', frames(93201, 20, 20, 4, (s, x, i) => part(s, () => bit(big(s, x), 5, 5, i))));

// The tubs, 22 x 24: for each topping, full, two scoops left, one, empty.
write(
	'pizza-tubs',
	frames(93301, 44, 48, 16, (s, x, n) =>
		part(s, () => {
			const g = big(s, x);
			const kind = Math.floor(n / 4);
			const left = 3 - (n % 4);
			const piles: P[] = [[11, 9], [7, 11], [15, 11], [11, 6], [6, 8], [16, 8]];
			for (let k = 0; k < left * 2; k++) {
				const [px, py] = piles[k] ?? [11, 9];
				bit(g, px, py, kind, 0.8);
			}
			const tub: P[] = [[2, 10], [20, 10], [18, 23], [4, 23]];
			g.dab(tub, STEEL);
			g.loop(tub, 1.1);
			g.draw([[2, 13], [20, 13]], 0.5);
		}),
	),
);

// The oven, 36 x 48: door shut, door open with the fire inside.
write(
	'pizza-oven',
	frames(93401, 72, 96, 2, (s, x, i) =>
		part(s, () => {
			const g = big(s, x);
			const body = box(1, 6, 35, 47);
			g.dab(body, '#b0a8bd');
			g.loop(body, 1.2);
			const mouth: P[] = [[6, 40], [6, 24], ...arc(18, 24, 12, 10, 180, 360, 14), [30, 40]];
			g.dab(mouth, i ? '#3d3b4a' : '#8b6a4e');
			g.loop(mouth, 1);
			if (i) {
				const fire: P[] = [[10, 40], [12, 32], [15, 36], [18, 28], [21, 35], [24, 31], [26, 40]];
				g.dab(fire, '#f4a259');
				g.loop(fire, 0.8);
				const door: P[] = [[6, 40], [30, 40], [32, 46], [4, 46]];
				g.dab(door, '#8b6a4e');
				g.loop(door, 1);
			} else g.draw([[14, 32], [22, 32]], 1.4);
			const pipe = box(14, 0, 22, 6);
			g.dab(pipe, STEEL);
			g.loop(pipe, 0.9);
		}),
	),
);

// The box, 80 x 72: open with its lid up, then shut.
write(
	'pizza-box',
	frames(93501, 160, 144, 2, (s, x, i) =>
		part(s, () => {
			const g = big(s, x);
			if (i === 0) {
				const lid: P[] = [[6, 30], [74, 30], [70, 2], [10, 2]];
				g.dab(lid, CARD);
				g.loop(lid, 1.2);
				const tray = box(4, 30, 76, 70);
				g.dab(tray, '#d9bf96');
				g.loop(tray, 1.2);
				g.loop(box(8, 33, 72, 67), 0.6);
				return;
			}
			const shut = box(4, 34, 76, 70);
			g.dab(shut, CARD);
			g.loop(shut, 1.2);
			g.draw([[4, 40], [76, 40]], 0.7);
			const logo = ellipse(40, 54, 10, 8, 16);
			g.dab(logo, RED);
			g.loop(logo, 0.8);
		}),
	),
);

// The scooter, 40 x 32, with the box on the back.
write(
	'pizza-scooter',
	frames(93601, 80, 64, 1, (s, x) =>
		part(s, () => {
			const g = big(s, x);
			for (const wx of [8, 32]) {
				const wheel = ellipse(wx, 26, 5, 5, 14);
				g.dab(wheel, '#3d3b4a');
				g.loop(wheel, 1);
			}
			const body: P[] = [[4, 24], [10, 16], [26, 16], [30, 10], [34, 10], [36, 24]];
			g.dab(body, RED);
			g.loop(body, 1.1);
			const crate = box(2, 6, 14, 16);
			g.dab(crate, CARD);
			g.loop(crate, 1);
			const rider = ellipse(22, 6, 4, 4.5, 14);
			g.dab(rider, '#f2c9a5');
			g.loop(rider, 0.9);
			const helmet: P[] = [[17.5, 5], ...arc(22, 5, 4.5, 4.5, 180, 360, 10), [26.5, 5]];
			g.dab(helmet, YELLOW);
			g.loop(helmet, 0.9);
			const coat = box(18, 10, 25, 17);
			g.dab(coat, BLUE);
			g.loop(coat, 0.9);
			g.draw([[24, 12], [31, 11]], 1);
		}),
	),
);
void CHEESE;
void TILE;
