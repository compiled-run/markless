// The scout bee for the Components "let a component tell you what happened" take: a frame of comb from inside the hive beside a map of the meadow round it (the sun at the top, the hive at the bottom, patches of clover, lavender and heather), a scout bee, a cluster of foragers with full pollen baskets, and the waggle dance's figure-of-eight.
import { YELLOW, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const HONEY = '#f2c14e';
const POLLEN = '#f0a14a';
const WOOD = '#e2c08f';
const CLOVER = '#f3b7c9';
const LAVENDER = '#b9a3e0';
const HEATHER = '#e59ac9';
const GRASS = '#9fcf8e';

const tint = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);

// Fine lines laid straight on the hatch layer, for the comb's many cells.
const hair = (s: Sheet, pts: P[]) => void (s.hatch += pathOf(pts));

const hexAt = (cx: number, cy: number, r: number): P[] => Array.from({ length: 6 }, (_, i): P => [cx + Math.cos(((60 * i - 90) * Math.PI) / 180) * r, cy + Math.sin(((60 * i - 90) * Math.PI) / 180) * r]);

// Scene: 400 x 260. The comb panel is x 6 to 156; the map is x 166 to 398. Kept in step with meadow.ts.
const HIVE: P = [283, 240];
const PATCHES = { clover: [232, 196], lavender: [360, 150], heather: [215, 52] } as const;

// A bee seen from above, facing up, centred on (cx, cy) at size k (1 = 40 units across).
function bee(s: Sheet, cx: number, cy: number, k: number, turn: number, baskets: boolean): string {
	const at = (pts: P[]): P[] =>
		pts.map(([x, y]): P => {
			const [dx, dy] = [x * k, y * k];
			const c = Math.cos((turn * Math.PI) / 180);
			const n = Math.sin((turn * Math.PI) / 180);
			return [cx + dx * c - dy * n, cy + dx * n + dy * c];
		});
	let marks = '';
	for (const side of [-1, 1]) {
		const wing = at(ellipse(side * 8, -1, 7, 4.2, 16).map(([x, y]): P => [x, y]).map(([x, y]): P => [x + side * 1, y - 2]));
		loop(s, wing, 0.6);
		draw(s, at([[side * 3, -4], [side * 12, -1]]), 0.35);
		for (const [y, reach] of [[-3, 7], [0, 8], [3, 7]] as P[]) draw(s, at([[side * 3, y], [side * reach, y + 3], [side * (reach + 1), y + 6]]), 0.55);
		draw(s, at([[side * 1.5, -12], [side * 4, -16], [side * 6, -17]]), 0.7);
		if (baskets) {
			const basket = at(ellipse(side * 8.5, 9, 3.4, 3.8, 12));
			tint(s, basket, POLLEN);
			marks += onAccent(s, () => loop(s, basket, 0.6));
		}
	}
	const belly = at(ellipse(0, 9, 4.8, 8, 20));
	tint(s, belly, HONEY);
	marks += onAccent(s, () => {
		loop(s, belly, 1);
		for (const y of [6, 10, 14]) shade(s, at([[-4.6, y - 1.2], [4.6, y - 1.2], [4.2, y + 1.2], [-4.2, y + 1.2]]), 0, 0.8);
	});
	const chest = at(ellipse(0, -3, 4.2, 4, 14));
	loop(s, chest, 1.1);
	shade(s, chest, 0.8, 1);
	const head = at(ellipse(0, -9, 3.2, 2.8, 12));
	loop(s, head, 1);
	shade(s, head, -0.8, 1);
	return marks;
}

function scene(): string {
	const s = sheet(9101);
	const paper: P[][] = [];
	const accents: string[] = [];

	// The frame: top bar with its lugs, the side bars and the bottom bar, in pale wood.
	const top = box(0, 6, 162, 16);
	const left = box(6, 16, 14, 248);
	const right = box(148, 16, 156, 248);
	const bottom = box(6, 242, 156, 250);
	for (const bar of [top, left, right, bottom]) {
		paper.push(bar);
		tint(s, bar, WOOD);
	}
	accents.push(onAccent(s, () => {
		for (const bar of [top, left, right, bottom]) loop(s, bar, 1.3);
		draw(s, [[20, 10.5], [70, 11], [140, 10]], 0.5);
		for (const x of [10, 152]) draw(s, [[x, 60], [x - 0.5, 120], [x, 200]], 0.5);
	}));

	// The comb: cells with a point at the top and bottom, honey capped along the top, pollen below it.
	const r = 5.4;
	const w = Math.sqrt(3) * r;
	for (let row = 0; row * r * 1.5 + 22 < 240; row++) {
		const y = 22 + row * r * 1.5;
		for (let col = 0; ; col++) {
			const x = 14 + w / 2 + col * w + (row % 2 ? w / 2 : 0);
			if (x + w / 2 > 148.5) break;
			const cell = hexAt(x, y, r);
			hair(s, [...cell, cell[0]!]);
			if (row < 3 || (row < 5 && (col < 3 || col > 10))) tint(s, hexAt(x, y, r - 1.1), HONEY);
			else if (row < 6 && (col + row) % 3 === 0) tint(s, ellipse(x, y, 1.8, 1.8, 8), POLLEN);
		}
	}

	// Two house bees busy on the comb, away from the dance floor in the middle.
	accents.push(bee(s, 30, 62, 0.8, 30, false));
	accents.push(bee(s, 130, 90, 0.8, -40, false));
	accents.push(bee(s, 32, 140, 0.8, 80, false));
	accents.push(bee(s, 104, 48, 0.8, 160, false));

	// The map: a border, grass, a hedge along the bottom left and the sun at the top.
	const map = box(166, 4, 398, 256);
	loop(s, map, 1.3);
	for (let i = 0; i < 70; i++) {
		const x = 176 + ((i * 53) % 214);
		const y = 14 + ((i * 37) % 232);
		const near = Object.values(PATCHES).some(([px, py]) => Math.hypot(px - x, py - y) < 30) || Math.hypot(HIVE[0] - x, HIVE[1] - 6 - y) < 22 || (Math.abs(x - 283) < 20 && y < 34);
		if (!near) for (const [dx, dy] of [[-1.5, -3.5], [0, -4.5], [1.8, -3]] as P[]) draw(s, [[x, y], [x + dx, y + dy]], 0.55);
	}
	for (let x = 172; x < 246; x += 9) {
		const bush = ellipse(x, 250, 6, 4, 12);
		tint(s, bush, GRASS);
		accents.push(onAccent(s, () => loop(s, bush, 0.8)));
	}
	const sun = ellipse(283, 18, 7, 7, 16);
	tint(s, sun, YELLOW);
	accents.push(onAccent(s, () => loop(s, sun, 1.1)));
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		draw(s, [[283 + Math.cos(a) * 10, 18 + Math.sin(a) * 10], [283 + Math.cos(a) * 14, 18 + Math.sin(a) * 14]], 0.9);
	}

	// The patches, drawn from above, each a ring of flowers round its centre.
	const patch = (cx: number, cy: number, colour: string, kind: 'clover' | 'lavender' | 'heather') => {
		for (let i = 0; i < 16; i++) {
			const a = i * 2.4;
			const d = 4 + (i % 5) * 4.2;
			const x = cx + Math.cos(a) * d;
			const y = cy + Math.sin(a) * d * 0.9;
			if (kind === 'clover') {
				const head = ellipse(x, y, 3, 3, 10);
				tint(s, head, colour);
				accents.push(onAccent(s, () => {
					loop(s, head, 0.7);
					dot(s, x, y, 0.5);
				}));
				draw(s, [[x + 3, y + 2], [x + 6, y + 4]], 0.6);
			}
			if (kind === 'lavender') {
				const spike: P[] = [[x - 1.6, y + 3], [x, y - 4], [x + 1.6, y + 3]];
				tint(s, spike, colour);
				accents.push(onAccent(s, () => loop(s, spike, 0.7)));
				draw(s, [[x, y + 3], [x + 0.5, y + 6]], 0.6);
			}
			if (kind === 'heather') {
				for (const [dx, dy] of [[0, 0], [2.4, 1.2], [-2.2, 1.6]] as P[]) {
					const bell = ellipse(x + dx, y + dy, 1.4, 1.6, 8);
					tint(s, bell, colour);
					accents.push(onAccent(s, () => loop(s, bell, 0.5)));
				}
			}
		}
	};
	patch(...PATCHES.clover, CLOVER, 'clover');
	patch(...PATCHES.lavender, LAVENDER, 'lavender');
	patch(...PATCHES.heather, HEATHER, 'heather');

	// The hive on its stand: roof, two boxes and the entrance on the landing board, which is where the map is measured from.
	const [hx, hy] = HIVE;
	const roof = box(hx - 13, hy - 28, hx + 13, hy - 23);
	const boxes = box(hx - 11, hy - 23, hx + 11, hy - 1);
	paper.push(roof, boxes);
	tint(s, boxes, WOOD);
	accents.push(onAccent(s, () => {
		loop(s, boxes, 1.1);
		draw(s, [[hx - 11, hy - 12], [hx + 11, hy - 12]], 0.8);
		draw(s, [[hx - 5, hy - 2], [hx + 5, hy - 2]], 1.4);
	}));
	loop(s, roof, 1.2);
	shade(s, roof, -0.9, 1.6);
	draw(s, [[hx - 9, hy], [hx + 9, hy]], 1.1);
	for (const x of [hx - 8, hx + 8]) draw(s, [[x, hy], [x, hy + 7]], 0.9);

	return finish(s, '0 0 400 260', paper, accents.join(''));
}

function scout(): string {
	const s = sheet(9201);
	return finish(s, '0 0 40 40', [], bee(s, 20, 21, 1, 0, false));
}

// Three foragers flying together, pollen baskets on their back legs, 60 x 40.
function foragers(): string {
	const s = sheet(9301);
	const marks = [bee(s, 14, 24, 0.55, 0, true), bee(s, 32, 13, 0.55, 0, true), bee(s, 46, 27, 0.55, 0, true)].join('');
	return finish(s, '0 0 60 40', [], marks);
}

// The waggle dance as a beekeeper draws it, 48 x 68 for a waggle run 60 long: the straight run with its zigzag, then the return loop right and the return loop left back to the start.
function dance(): string {
	const s = sheet(9401);
	const [cx, base, run, rx] = [24, 64, 60, 18];
	const zig: P[] = Array.from({ length: 13 }, (_, i): P => [cx + (i % 2 ? 2.6 : -2.6) * (i > 0 && i < 12 ? 1 : 0), base - (run * i) / 12]);
	draw(s, zig, 1.4);
	draw(s, arc(cx, base - run / 2, rx, run / 2, -90, 90, 20), 1.1);
	draw(s, arc(cx, base - run / 2, rx, run / 2, 90, 270, 20), 1.1);
	for (const side of [-1, 1]) {
		const [x, y] = [cx + side * rx, base - run / 2];
		draw(s, [[x - 3, y - 2.5], [x, y + 1.5], [x + 3, y - 2.5]], 1);
	}
	return finish(s, '0 0 48 68', []).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// The line straight up the comb that stands for the sun, with a small sun at its top, 20 x 100.
function sunline(): string {
	const s = sheet(9501);
	for (let y = 18; y < 98; y += 7) draw(s, [[10, y], [10, y + 3.5]], 1.2);
	const sun = ellipse(10, 9, 4.5, 4.5, 12);
	tint(s, sun, YELLOW);
	const marks = onAccent(s, () => loop(s, sun, 0.9));
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		draw(s, [[10 + Math.cos(a) * 6.5, 9 + Math.sin(a) * 6.5], [10 + Math.cos(a) * 9, 9 + Math.sin(a) * 9]], 0.6);
	}
	return finish(s, '0 0 20 100', [], marks);
}

write('cp-scout-hive', scene());
write('cp-scout-bee', scout());
write('cp-scout-foragers', foragers());
write('cp-scout-dance', dance());
write('cp-scout-sun', sunline());
