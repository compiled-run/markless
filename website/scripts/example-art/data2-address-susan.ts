// The lazy susan, for Page data "a page loads what its address names": the round table, the turning tray, four dishes seen from above, your plate and chopsticks, and the card the kitchen writes on.
// Run from website/: node --experimental-strip-types scripts/example-art/data2-address-susan.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf, seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const WOOD = '#c98f5f';
const TRAY = '#e3b98a';
const CHINA = '#f6f2ea';
const at = (pts: P[], dx: number, dy = 0): P[] => pts.map(([x, y]) => [x + dx, y + dy] as P);
const solid = (s: Sheet, pts: P[]) => void (s.ink += pathOf(jitter(pts, s.seed++, 0.2), true));

// The table, 100 x 100: a round top with its grain.
function table(): string {
	const s = sheet(8101);
	const top = ellipse(50, 50, 48, 48, 72);
	const marks = onAccent(s, () => {
		dab(s, top, WOOD);
		loop(s, top, 1.6);
		loop(s, ellipse(50, 50, 45.5, 45.5, 72), 0.6);
		const rnd = seeded(81);
		for (let k = 0; k < 9; k++) {
			const r = 8 + k * 4.2 + rnd() * 1.5;
			const from = rnd() * 360;
			draw(s, arc(50, 50, r, r, from, from + 40 + rnd() * 50, 10), 0.35);
		}
		shade(s, arc(50, 50, 44, 44, 20, 160, 18), -0.9, 2.6);
	});
	return finish(s, '0 0 100 100', [top], marks);
}

// The tray, 100 x 100, with four dishes on it, each 34 across, the one at the bottom faces your plate.
function tray(): string {
	const s = sheet(8201);
	const disc = ellipse(50, 50, 48, 48, 72);
	let marks = onAccent(s, () => {
		dab(s, disc, TRAY);
		loop(s, disc, 1.5);
		loop(s, ellipse(50, 50, 8, 8, 24), 0.8);
		dot(s, 50, 50, 1.4);
	});
	// Dish k sits at angle 90 - k * 90 from the centre: bottom, right, top, left.
	const spots: P[] = [[50, 79], [79, 50], [50, 21], [21, 50]];
	const dishes = [dumplings, noodles, fish, greens];
	dishes.forEach((dish, k) => {
		marks += onAccent(s, () => dish(s, spots[k]![0], spots[k]![1]));
	});
	return finish(s, '0 0 100 100', [disc], marks);
}

// A bamboo steamer of six dumplings, pleats on top.
function dumplings(s: Sheet, cx: number, cy: number) {
	const rim = ellipse(cx, cy, 15, 15, 40);
	dab(s, rim, '#d9c27e');
	loop(s, rim, 1.3);
	loop(s, ellipse(cx, cy, 12.5, 12.5, 36), 0.7);
	for (let k = 0; k < 6; k++) {
		const a = (k / 6) * Math.PI * 2;
		const [x, y] = [cx + Math.cos(a) * 6.5, cy + Math.sin(a) * 6.5];
		const bun = ellipse(x, y, 3.6, 3.6, 16);
		dab(s, bun, '#fbf4e4');
		loop(s, bun, 0.9);
		for (let p = 0; p < 3; p++) draw(s, [[x, y], [x + Math.cos(a + 1 + p) * 2.4, y + Math.sin(a + 1 + p) * 2.4]], 0.45);
	}
}

// A bowl of noodles in red chilli oil, with spring onion.
function noodles(s: Sheet, cx: number, cy: number) {
	const bowl = ellipse(cx, cy, 15, 15, 40);
	dab(s, bowl, CHINA);
	loop(s, bowl, 1.3);
	const soup = ellipse(cx, cy, 11.5, 11.5, 36);
	dab(s, soup, '#e7784e');
	loop(s, soup, 0.8);
	for (let k = 0; k < 7; k++) draw(s, arc(cx + (k % 3) - 1, cy + (k % 2) - 0.5, 3 + k, 2 + k * 0.8, 200 + k * 30, 320 + k * 30, 8), 0.7);
	for (const [dx, dy] of [[-4, -5], [5, -2], [-2, 6], [6, 5]] as const) {
		dab(s, ellipse(cx + dx, cy + dy, 1.3, 1.3, 8), '#8ccf78');
		loop(s, ellipse(cx + dx, cy + dy, 1.2, 1.2, 8), 0.5);
	}
	for (const a of [0, 1, 2, 3, 4, 5, 6, 7]) dot(s, cx + Math.cos(a * 0.8) * 13.2, cy + Math.sin(a * 0.8) * 13.2, 0.5);
}

// A whole steamed fish on an oval plate, ginger shreds on top.
function fish(s: Sheet, cx: number, cy: number) {
	const plate = ellipse(cx, cy, 16, 11, 40);
	dab(s, plate, CHINA);
	loop(s, plate, 1.3);
	const body: P[] = [[cx - 9, cy], [cx - 5, cy - 4.4], [cx + 2, cy - 4.6], [cx + 7, cy - 2], [cx + 8.5, cy], [cx + 7, cy + 2], [cx + 2, cy + 4.6], [cx - 5, cy + 4.4]];
	dab(s, body, '#c9c4b8');
	loop(s, body, 1);
	const tail: P[] = [[cx - 9, cy], [cx - 13.5, cy - 4], [cx - 12.5, cy], [cx - 13.5, cy + 4]];
	dab(s, tail, '#c9c4b8');
	loop(s, tail, 0.9);
	dot(s, cx + 5.4, cy - 1.2, 0.8);
	draw(s, arc(cx + 2.5, cy, 3, 4, 280, 440, 8), 0.6);
	for (const [dx, dy] of [[-4, -1], [-1, 1], [-3, 2], [0, -2]] as const) draw(s, [[cx + dx, cy + dy], [cx + dx + 2.5, cy + dy - 0.8]], 0.9);
	for (const [dx, dy] of [[-6, 0], [-2, -0.5], [2, 0.5]] as const) dab(s, ellipse(cx + dx, cy + dy, 0.9, 0.6, 6), '#8ccf78');
}

// Garlic greens: a plate of pak choi halves, leaves out, stems in.
function greens(s: Sheet, cx: number, cy: number) {
	const plate = ellipse(cx, cy, 15, 15, 40);
	dab(s, plate, CHINA);
	loop(s, plate, 1.3);
	for (let k = 0; k < 5; k++) {
		const a = (k / 5) * Math.PI * 2 + 0.3;
		const [ux, uy] = [Math.cos(a), Math.sin(a)];
		const leaf: P[] = [
			[cx + ux * 2, cy + uy * 2],
			[cx + ux * 7 - uy * 4, cy + uy * 7 + ux * 4],
			[cx + ux * 12, cy + uy * 12],
			[cx + ux * 7 + uy * 4, cy + uy * 7 - ux * 4],
		];
		dab(s, leaf, '#6fbf64');
		loop(s, leaf, 0.9);
		draw(s, [[cx + ux * 2.5, cy + uy * 2.5], [cx + ux * 10, cy + uy * 10]], 0.6);
		dab(s, ellipse(cx + ux * 3.4, cy + uy * 3.4, 1.8, 1.8, 8), '#e9f2d6');
	}
	for (const [dx, dy] of [[-2, 1], [2, -1], [0, 2.4]] as const) dot(s, cx + dx, cy + dy, 0.6);
}

// Your plate with chopsticks resting beside it, 80 x 80.
function plate(): string {
	const s = sheet(8301);
	const rim = ellipse(36, 42, 30, 30, 48);
	const sticks = [0, 5].map((dx): P[] => [[70 + dx, 8], [72.4 + dx, 8], [73.4 + dx, 76], [71.6 + dx, 76]]);
	const marks = onAccent(s, () => {
		dab(s, rim, CHINA);
		loop(s, rim, 1.4);
		loop(s, ellipse(36, 42, 21, 21, 40), 0.7);
		shade(s, arc(36, 42, 27, 27, 30, 150, 14), -0.9, 2.2);
		for (const stick of sticks) {
			dab(s, stick, '#b5703f');
			loop(s, stick, 0.8);
		}
		for (const dx of [0, 5]) solid(s, [[70 + dx, 8], [72.4 + dx, 8], [72.5 + dx, 14], [70.1 + dx, 14]]);
	});
	return finish(s, '0 0 80 80', [rim, ...sticks], marks);
}

// The card, 120 x 40: a folded paper card standing on the table, with a little gold rule under its heading.
function card(): string {
	const s = sheet(8401);
	const face = roundRect(2, 2, 118, 38, 2);
	const marks = onAccent(s, () => {
		dab(s, face, '#fffaf0');
		loop(s, face, 1.3);
		draw(s, [[8, 15], [112, 15.4]], 0.5);
		dab(s, at([[50, 13.6], [70, 13.6], [70, 16.4], [50, 16.4]], 0), YELLOW);
		shade(s, [[3, 35], [117, 35], [117, 37.5], [3, 37.5]], -0.9, 1.8);
	});
	return finish(s, '0 0 120 40', [face], marks);
}

write('data2-susan-table', table());
write('data2-susan-tray', tray());
write('data2-susan-plate', plate());
write('data2-susan-card', card());
