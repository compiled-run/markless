// The coin crate level for Testing "You test the component you ship": a treehouse deck under a big branch, a wooden coin crate hanging from it on two ropes, a jumper under it, a coin, a scoreboard plate, the test's tag and its two stamps.
// Run from website/: node --experimental-strip-types scripts/example-art/testing-ships-coin.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, pen, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { line } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const BARK = '#c9a27a';
const PLANK = '#e8c39e';
const LEAF = '#a8d68f';
const PINE = '#cfe6c0';
const CRATE = '#f2cf8e';
const DULL = '#c4ab8c';
const GOLD = '#ffd84d';
const LAMP = '#ffe9a3';
const SKIN = '#d9a27a';
const HAT = '#c9b8e8';
const HOODIE = '#a9d8d2';
const TROUSERS = '#9fb6dc';
const BOOT = '#b07a4a';
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const shift = (pts: P[], dx: number, dy = 0): P[] => pts.map(([x, y]) => [x + dx, y + dy] as P);

function star(cx: number, cy: number, r: number, inner: number, points = 5): P[] {
	return Array.from({ length: points * 2 }, (_, i) => {
		const a = (i * Math.PI) / points - Math.PI / 2;
		const k = i % 2 ? inner : r;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as P;
	});
}

// One pointed leaf from its stem at (x, y), pointing at angle deg.
function leaf(x: number, y: number, deg: number, len: number): P[] {
	const a = (deg * Math.PI) / 180;
	const [ux, uy] = [Math.cos(a), Math.sin(a)];
	const [nx, ny] = [-uy, ux];
	const w = len * 0.32;
	return [
		[x, y],
		[x + ux * len * 0.5 + nx * w, y + uy * len * 0.5 + ny * w],
		[x + ux * len, y + uy * len],
		[x + ux * len * 0.5 - nx * w, y + uy * len * 0.5 - ny * w],
	];
}

function twig(s: Sheet, leaves: P[][], x: number, y: number, degs: number[], len: number) {
	for (const deg of degs) {
		const shape = leaf(x, y, deg, len);
		leaves.push(shape);
		dab(s, shape, LEAF);
		loop(s, shape, 0.9);
		draw(s, [shape[0]!, shape[2]!], 0.5);
	}
}

// A hanging rope from (x, y0) to (x, y1), twisted.
function rope(s: Sheet, x: number, y0: number, y1: number) {
	draw(s, [[x, y0], [x + 0.3, y1]], 1.1);
	for (let y = y0 + 1.5; y < y1 - 0.5; y += 2.2) draw(s, [[x - 1, y], [x + 1, y + 1.1]], 0.5);
}

// The level is 240 x 240: a treehouse deck from y 198, a branch from the trunk at the left with the crate's ropes at x 111 and 129 (the crate is 106..134 x 70..98), a railing on the right, pines far below.
function world(): string {
	const s = sheet(9101);
	const pines: P[] = [[24, 200]];
	for (const [x, h] of [[38, 152], [50, 168], [62, 146], [76, 170], [90, 156], [104, 174], [118, 160], [132, 150], [146, 166]] as P[]) {
		pines.push([x - 6, h + 12], [x, h], [x + 6, h + 12]);
	}
	pines.push([158, 198]);
	const trunk: P[] = [[0, 0], [22, 0], [24, 50], [27, 140], [32, 198], [0, 198]];
	const branch: P[] = [[22, 48], [60, 50], [110, 54], [150, 56], [160, 58], [150, 61], [110, 62], [60, 63], [24, 68]];
	const deck = box(0, 198, 240, 211);
	const beam = box(0, 211, 240, 218);
	const posts = [box(36, 218, 44, 240), box(118, 218, 126, 240), box(198, 218, 206, 240)];
	const rail = box(166, 168, 240, 173);
	const balusters = [box(170, 173, 175, 198), box(202, 173, 207, 198), box(232, 173, 237, 198)];
	const lamp = roundRect(52, 80, 62, 94, 2);
	const leaves: P[][] = [];
	const marks = onAccent(s, () => {
		dab(s, pines, PINE);
		loop(s, pines, 1);
		for (const [x, y] of [[50, 182], [76, 186], [104, 188], [132, 178]] as P[]) draw(s, [[x - 3, y + 3], [x, y], [x + 3, y + 3]], 0.6);
		dab(s, trunk, BARK);
		loop(s, trunk, 1.6);
		for (const [x, y0, y1] of [[6, 10, 70], [13, 40, 120], [8, 110, 190], [19, 130, 196], [16, 4, 34]] as [number, number, number][]) {
			draw(s, [[x, y0], [x + 1.5, (y0 + y1) / 2], [x - 0.5, y1]], 0.8);
		}
		loop(s, ellipse(12, 150, 4, 5.5, 14), 1);
		shade(s, ellipse(12, 150, 3, 4.5, 12), -0.9, 1.4);
		dab(s, branch, BARK);
		loop(s, branch, 1.5);
		draw(s, [[40, 57], [70, 57.5], [96, 58.8]], 0.6);
		shade(s, [[24, 64], [110, 59], [110, 62], [24, 68]], -0.9, 1.8);
		dab(s, rail, PLANK);
		for (const b of balusters) dab(s, b, PLANK);
		loop(s, rail, 1.2);
		for (const b of balusters) loop(s, b, 1.1);
		dab(s, deck, PLANK);
		loop(s, deck, 1.5);
		draw(s, [[0, 204.5], [240, 204.8]], 0.7);
		for (let x = 18; x < 240; x += 26) {
			draw(s, [[x, 198.6], [x + 0.2, 210.4]], 0.8);
			dot(s, x - 3, 201.5, 0.6);
			dot(s, x + 3, 207.8, 0.6);
		}
		dab(s, beam, BARK);
		loop(s, beam, 1.3);
		for (const post of posts) {
			dab(s, post, BARK);
			loop(s, post, 1.2);
		}
		draw(s, [[44, 220], [80, 238]], 1.1);
		draw(s, [[118, 220], [82, 238]], 1.1);
		draw(s, [[206, 220], [236, 236]], 1.1);
		shade(s, box(0, 214, 240, 217.5), -0.9, 2);
		twig(s, leaves, 158, 57, [-60, -20, 20, 60, -100], 13);
		twig(s, leaves, 132, 55, [-80, -40], 11);
		twig(s, leaves, 22, 30, [-30, 10, 50, -70], 15);
		twig(s, leaves, 24, 110, [-20, 25], 13);
		for (const [x, y, deg] of [[72, 128, 30], [190, 112, -40], [150, 144, 70], [96, 30, 150]] as [number, number, number][]) {
			const drift = leaf(x, y, deg, 8);
			leaves.push(drift);
			dab(s, drift, LEAF);
			loop(s, drift, 0.8);
		}
		draw(s, [[57, 63], [57, 80]], 0.9);
		dab(s, lamp, LAMP);
		loop(s, lamp, 1.2);
		draw(s, [[52, 84], [62, 84]], 0.7);
		draw(s, [[52, 90], [62, 90]], 0.7);
		loop(s, ellipse(57, 87, 1.6, 2.2, 8), 0.7);
	});
	rope(s, 111, 62, 71);
	rope(s, 129, 61.5, 71);
	for (const [x, y] of [[176, 118], [186, 114]] as P[]) draw(s, [[x - 3, y], [x, y + 1.5], [x + 3, y]], 0.8);
	shade(s, ellipse(105, 199.5, 17, 1.6, 16), -0.9, 1.6);
	return finish(s, '0 0 240 240', [pines, trunk, branch, deck, beam, ...posts, rail, ...balusters, lamp, ...leaves], marks);
}

// The coin crate, 28 x 28: full with a painted coin on its slats, then dull, cracked and empty.
function block(): string {
	const s = sheet(9201);
	const shapes: P[][] = [];
	let marks = '';
	for (const frame of [0, 1]) {
		const ox = frame * 28;
		const face = shift(roundRect(1.4, 2.6, 26.6, 27, 1.4), ox);
		shapes.push(face);
		marks += onAccent(s, () => {
			dab(s, face, frame ? DULL : CRATE);
			loop(s, face, 1.6);
			for (const [x, y] of [[5.5, 1.2], [22.5, 1.2]] as P[]) loop(s, shift(ellipse(x, y + 1.2, 1.6, 1.4, 10), ox), 0.8);
			loop(s, shift(box(4, 5.4, 24, 24.4), ox), 0.9);
			for (const y of [11.6, 18.2]) draw(s, shift([[4, y], [24, y + 0.2]], ox), 0.7);
			for (const [x, y] of [[2.9, 4], [25.1, 4], [2.9, 25.6], [25.1, 25.6]] as P[]) dot(s, ox + x, y, 0.65);
			if (frame === 0) {
				const disc = shift(ellipse(14, 14.8, 5.4, 5.6, 20), ox);
				dab(s, disc, GOLD);
				loop(s, disc, 1.1);
				draw(s, shift([[14, 11.6], [14.1, 18]], ox), 1.1);
				shade(s, shift(box(4.4, 20.4, 23.6, 24), ox), -0.9, 2);
			} else {
				draw(s, shift(arc(14, 14.8, 5.4, 5.6, 200, 330, 6), ox), 0.5);
				draw(s, shift([[7, 12], [10, 15], [9, 18]], ox), 0.8);
				draw(s, shift([[19, 7], [21.5, 10.5]], ox), 0.7);
				shade(s, shift(box(4.4, 5.8, 23.6, 24), ox), -0.9, 2.6);
			}
		});
	}
	return finish(s, '0 0 56 28', shapes, marks);
}

// A gold coin, 16 x 20.
function coin(): string {
	const s = sheet(9301);
	const face = ellipse(8, 10, 6.6, 8.6, 28);
	const marks = onAccent(s, () => {
		dab(s, face, GOLD);
		loop(s, face, 1.4);
		loop(s, ellipse(8, 10, 4.2, 6.1, 22), 0.8);
		draw(s, [[8, 6.2], [8.1, 13.8]], 1.4);
		shade(s, arc(8, 10, 6, 8, -60, 80, 8).concat([[10.5, 13], [11, 7]]), -0.9, 1.5);
	});
	return finish(s, '0 0 16 20', [face], marks);
}

// The jumper, 36 x 56 per frame, feet at y 55: standing, jumping fist first, dizzy after a bonk, cheering.
type Pose = 'stand' | 'jump' | 'bonk' | 'cheer';

function jumper(): string {
	const s = sheet(9401);
	const shapes: P[][] = [];
	let marks = '';
	(['stand', 'jump', 'bonk', 'cheer'] as Pose[]).forEach((pose, frame) => {
		const at = (pts: P[]) => shift(pts, frame * 36);
		const x = (v: number) => v + frame * 36;
		const tucked = pose === 'jump';
		const legs = tucked
			? [roundRect(11, 40, 17.5, 47, 2), roundRect(19, 41, 25, 51, 2)]
			: [roundRect(11, 41, 17.5, 50, 2), roundRect(18.5, 41, 25, 50, 2)];
		const boots = tucked
			? [roundRect(8, 45, 18, 50.5, 2.4), roundRect(18.5, 49.5, 28, 55, 2.4)]
			: [roundRect(8, 49.5, 18, 55, 2.4), roundRect(18, 49.5, 28, 55, 2.4)];
		const torso = roundRect(9, 28, 27, 43, 4.5);
		const head = ellipse(18, 20, 9, 9.2, 28);
		const hat: P[] = [...arc(18, 17.5, 9.6, 9, 180, 360, 14), [27.6, 18.5], [8.4, 18.5]];
		const pom = ellipse(18, 7.2, 3, 3, 12);
		const arms: [P, P][] =
			pose === 'jump' ? [[[10, 31], [3, 36]], [[26, 30], [29, 3.2]]]
			: pose === 'cheer' ? [[[10, 31], [3, 15]], [[26, 31], [33, 15]]]
			: pose === 'bonk' ? [[[10, 31], [2, 38]], [[26, 31], [34, 38]]]
			: [[[10, 31], [6, 41]], [[26, 31], [30, 41]]];
		const mittens = arms.map(([, [mx, my]]) => ellipse(mx, my, 2.9, 2.9, 12));
		const parts = [...legs.map(at), ...boots.map(at), at(torso), at(head), at(hat), at(pom), ...mittens.map(at)];
		shapes.push(...parts);
		marks += onAccent(s, () => {
			for (const leg of legs) dab(s, at(leg), TROUSERS);
			for (const boot of boots) dab(s, at(boot), BOOT);
			for (const leg of legs) loop(s, at(leg), 0.75);
			for (const boot of boots) loop(s, at(boot), 0.8);
			for (const [[ax, ay], [bx, by]] of arms) {
				const sleeve = [[ax, ay], [bx, by]] as P[];
				s.wash += `<path fill="${HOODIE}" d="${line(at(sleeve), { ...pen(s, 4.6) })}"/>`;
				draw(s, at(sleeve), 0.55);
			}
			dab(s, at(torso), HOODIE);
			loop(s, at(torso), 0.95);
			draw(s, at([[14, 36], [22, 36]]), 0.55);
			draw(s, at(arc(18, 29, 5, 2.6, 10, 170, 8)), 0.6);
			shade(s, at(box(10.5, 38, 25.5, 42)), -0.9, 1.8);
			for (const mitten of mittens) {
				dab(s, at(mitten), HAT);
				loop(s, at(mitten), 0.7);
			}
			dab(s, at(head), SKIN);
			loop(s, at(head), 0.95);
			dab(s, at(hat), HAT);
			loop(s, at(hat), 0.9);
			for (const hx of [12, 16, 20, 24]) draw(s, at([[hx, 16], [hx + 0.2, 18.2]]), 0.45);
			dab(s, at(pom), HAT);
			loop(s, at(pom), 0.7);
			// Faces.
			const ey = 21.5;
			if (pose === 'stand') {
				dot(s, x(14.4), ey, 0.95);
				dot(s, x(21.6), ey, 0.95);
				draw(s, at(arc(18, 24.6, 3, 1.8, 20, 160, 8)), 0.7);
			}
			if (pose === 'jump') {
				dot(s, x(14.6), ey + 0.3, 1.1);
				dot(s, x(21.4), ey + 0.3, 1.1);
				draw(s, at([[12.4, 19.4], [16, 20.2]]), 0.7);
				draw(s, at([[23.6, 19.4], [20, 20.2]]), 0.7);
				draw(s, at([[15.6, 25.6], [18, 25.2], [20.4, 25.6]]), 0.7);
			}
			if (pose === 'bonk') {
				for (const ex of [14.4, 21.6]) draw(s, at(arc(ex, ey, 1.8, 1.8, 0, 300, 10).concat(arc(ex, ey, 0.8, 0.8, 300, 600, 6))), 0.55);
				draw(s, at([[14.5, 26], [16.2, 25], [18, 26], [19.8, 25], [21.5, 26]]), 0.65);
				for (const [sx, sy] of [[8, 4], [18, 1.6], [28, 4]] as P[]) {
					const tiny = star(sx, sy + 2, 2.6, 1.1);
					dab(s, at(tiny), YELLOW);
					loop(s, at(tiny), 0.5);
				}
			}
			if (pose === 'cheer') {
				for (const ex of [14.4, 21.6]) draw(s, at(arc(ex, ey + 1, 1.8, 1.6, 200, 340, 6)), 0.7);
				const grin = arc(18, 24.2, 3.4, 3, 0, 180, 10);
				dab(s, at(grin), PINK);
				loop(s, at(grin), 0.65);
				for (const bx of [11.8, 24.2]) dab(s, at(ellipse(bx, 24, 1.6, 0.9, 8)), PINK);
			}
		});
	});
	return finish(s, '0 0 144 56', shapes, marks);
}

// The scoreboard plate, 88 x 24, a coin at its left end.
function hud(): string {
	const s = sheet(9501);
	const plate = roundRect(1.5, 1.5, 86.5, 22.5, 4);
	const face = ellipse(12, 12, 5.2, 6.8, 22);
	const marks = onAccent(s, () => {
		dab(s, face, GOLD);
		loop(s, face, 1.1);
		draw(s, [[12, 8.8], [12.1, 15.2]], 1.1);
	});
	loop(s, plate, 1.5);
	shade(s, box(3, 19, 85, 21.5), -0.9, 2);
	return finish(s, '0 0 88 24', [plate, face], marks);
}

// The test's tag, 110 x 66, hung by two strings from the top of the level.
function tag(): string {
	const s = sheet(9601);
	const card = roundRect(2, 10, 108, 64, 4);
	draw(s, [[18, 0], [20, 10]], 1);
	draw(s, [[92, 0], [90, 10]], 1);
	loop(s, card, 1.5);
	for (const [hx, hy] of [[20, 14], [90, 14]] as P[]) loop(s, ellipse(hx, hy, 1.6, 1.6, 10), 0.8);
	shade(s, box(4, 60, 106, 63), -0.9, 2);
	draw(s, [[96, 64], [106, 54]], 0.8);
	return finish(s, '0 0 110 66', [card], '');
}

// The rubber stamp's ring, 96 x 30: green for a pass, red for a fail.
function stamp(): string {
	const s = sheet(9701);
	let rings = '';
	for (const [frame, ink] of [[0, 'g'], [1, 'r']] as [number, string][]) {
		const ring = shift(roundRect(2, 2, 94, 28, 4), frame * 96);
		const inner = shift(roundRect(4.6, 4.6, 91.4, 25.4, 3), frame * 96);
		for (const [pts, w] of [[ring, 2.2], [inner, 0.9]] as [P[], number][]) rings += `<path class="${ink}" d="${line([...pts, pts[0]!], pen(s, w))}"/>`;
	}
	const inks = '.g{fill:#2f9a4a}.r{fill:#d0455b}@media(prefers-color-scheme:dark){.g{fill:#6fcf7f}.r{fill:#ff8f8f}}';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 30"><style>${inks}</style>${rings}</svg>`;
}

write('coin-level-world', world());
write('coin-level-block', block());
write('coin-level-coin', coin());
write('coin-level-jumper', jumper());
write('coin-level-hud', hud());
write('coin-level-tag', tag());
write('coin-level-stamp', stamp());
