// A tiny side-view jump game for the Shared "pages" round 4a: three 140 x 124 levels (meadow, cave, clouds), the hero, the things to bump, the doors and the HUD icons.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-r4a-hop.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish, frames, part } from './shared-kit.ts';

const GOLD = '#f2c94c';
const WOOD = '#c99a6a';
const DARK_WOOD = '#8b6a4e';
const LILAC = '#cdbdf2';
const SKY = '#cfe3f5';
const CLOUD = '#f3f6fb';
const STONE = '#c7c2cf';
const CRYSTAL = '#b9a3e8';
const PINK = '#f7a8c4';
const BRASS = '#e8c25a';
const SLIME = '#a9d98f';

// Each level is 140 wide and 124 tall; the ground's top is at 108.
const W = 140;
const H = 124;
const GROUND = 108;

const puff = (x: number, y: number, w: number): P[] => [
	...arc(x, y, w * 0.28, w * 0.22, 180, 360, 8),
	...arc(x + w * 0.4, y - 2, w * 0.32, w * 0.3, 190, 360, 8),
	...arc(x + w * 0.8, y, w * 0.26, w * 0.22, 200, 370, 8),
	[x + w * 0.8 + w * 0.26, y + 3],
	[x - w * 0.28, y + 3],
];

function tuft(s: Sheet, x: number, y: number) {
	const blades: P[] = [[x - 2.5, y], [x - 3, y - 4], [x - 1, y - 1.5], [x, y - 5], [x + 1, y - 1.5], [x + 3, y - 4], [x + 2.5, y]];
	dab(s, blades, GREEN);
	loop(s, blades, 0.6);
}

function flower(s: Sheet, x: number, y: number, colour: string) {
	draw(s, [[x, y], [x + 0.3, y - 6]], 0.6);
	for (const a of [0, 72, 144, 216, 288]) {
		const r = (a * Math.PI) / 180;
		const petal = ellipse(x + Math.cos(r) * 1.6, y - 7 + Math.sin(r) * 1.6, 1.3, 1.3, 8);
		dab(s, petal, colour);
		loop(s, petal, 0.4);
	}
	dot(s, x, y - 7, 0.6);
}

// An open doorway the hero came in by, at the level's left end.
function doorway(s: Sheet, x: number, frame: string) {
	const arch: P[] = [[x + 1, GROUND], [x + 1, GROUND - 21], ...arc(x + 10, GROUND - 21, 9, 8, 180, 360, 10), [x + 19, GROUND]];
	const inside: P[] = [[x + 3.5, GROUND], [x + 3.5, GROUND - 20], ...arc(x + 10, GROUND - 20, 6.5, 6, 180, 360, 10), [x + 16.5, GROUND]];
	dab(s, arch, frame);
	loop(s, arch, 1.1);
	dab(s, inside, '#3d3b4a');
	loop(s, inside, 0.8);
}

// The ground: a line, then earth down to the bottom with stones in it.
function earth(s: Sheet, x: number, angle: number) {
	draw(s, [[x, GROUND], [x + 50, GROUND - 0.5], [x + 100, GROUND + 0.4], [x + W, GROUND]], 1.4);
	shade(s, box(x, GROUND + 2, x + W, H), angle, 3.6);
	for (const [sx, sy] of [[14, 116], [52, 120], [88, 114], [124, 118]] as P[]) {
		const stone = ellipse(x + sx, sy, 3.2, 2, 10);
		dab(s, stone, STONE);
		loop(s, stone, 0.7);
	}
}

function meadow(s: Sheet, x: number) {
	let m = '';
	draw(s, [[x, 62], [x + 30, 52], [x + 64, 60], [x + 100, 48], [x + W, 56]], 0.7);
	draw(s, [[x, 84], [x + 40, 72], [x + 80, 82], [x + 112, 70], [x + W, 78]], 0.7);
	for (const [cx, cy, w] of [[x + 20, 28, 16], [x + 64, 24, 20]] as const) loop(s, puff(cx, cy, w), 0.7);
	for (const [bx, by] of [[x + 92, 30], [x + 99, 26]] as P[]) draw(s, [[bx - 3, by - 1], [bx, by + 0.6], [bx + 3, by - 1]], 0.6);
	earth(s, x, 0.6);
	m += part(s, () => {
		const sun = ellipse(x + 124, 28, 7, 7, 18);
		dab(s, sun, YELLOW);
		loop(s, sun, 1.1);
		doorway(s, x, STONE);
		for (const tx of [26, 50, 74, 96, 118]) tuft(s, x + tx, GROUND);
		flower(s, x + 34, GROUND, PINK);
		flower(s, x + 80, GROUND, YELLOW);
		flower(s, x + 104, GROUND, PINK);
	});
	return m;
}

function cave(s: Sheet, x: number) {
	let m = '';
	const roof: P[] = [[x, 15], [x + W, 15], [x + W, 26], [x + 128, 30], [x + 122, 42], [x + 116, 28], [x + 96, 27], [x + 88, 38], [x + 80, 27], [x + 58, 30], [x + 52, 44], [x + 46, 30], [x + 26, 27], [x + 20, 36], [x + 14, 27], [x, 29]];
	loop(s, roof, 1.2);
	shade(s, roof, -0.7, 3);
	earth(s, x, -0.6);
	shade(s, box(x + 1, 32, x + W - 1, GROUND - 2), -0.9, 9);
	m += part(s, () => {
		for (const [cx, h] of [[x + 30, 12], [x + 72, 9], [x + 118, 14]] as const) {
			const gem: P[] = [[cx - 4, GROUND], [cx - 3, GROUND - h * 0.7], [cx, GROUND - h], [cx + 3, GROUND - h * 0.7], [cx + 4, GROUND]];
			dab(s, gem, CRYSTAL);
			loop(s, gem, 0.8);
			draw(s, [[cx, GROUND - h], [cx, GROUND - 1]], 0.4);
		}
		doorway(s, x, DARK_WOOD);
	});
	return m;
}

function clouds(s: Sheet, x: number) {
	let m = '';
	for (const [cx, cy, w] of [[x + 14, 30, 14], [x + 60, 24, 20], [x + 104, 36, 14]] as const) loop(s, puff(cx, cy, w), 0.7);
	for (const [bx, by] of [[x + 38, 40], [x + 45, 36], [x + 126, 22]] as P[]) draw(s, [[bx - 3, by - 1], [bx, by + 0.6], [bx + 3, by - 1]], 0.6);
	m += part(s, () => {
		for (const [r, colour] of [[34, PINK], [30, YELLOW], [26, SKY]] as const) {
			const band: P[] = [...arc(x + 130, GROUND, r, r, 180, 270, 14), ...arc(x + 130, GROUND, r - 4, r - 4, 270, 180, 14)];
			dab(s, band, colour);
			loop(s, band, 0.6);
		}
		const floor: P[] = [[x, H]];
		for (let k = 0; k < 14; k++) floor.push(...arc(x + k * 10 + 5, GROUND + 1.5, 5, 3.5, 180, 360, 6));
		floor.push([x + W, H]);
		dab(s, floor, CLOUD);
		loop(s, floor, 1.2);
		doorway(s, x, BRASS);
	});
	return m;
}

// Small sprites are drawn at twice their size, so the pen stays fine.
function scaled(s: Sheet, _x0: number, k = 2) {
	const sc = (pts: P[]) => pts.map(([px, py]) => [px * k, py * k] as P);
	return {
		dab: (pts: P[], colour: string) => dab(s, sc(pts), colour),
		loop: (pts: P[], w?: number) => loop(s, sc(pts), w),
		draw: (pts: P[], w?: number) => draw(s, sc(pts), w),
		dot: (px: number, py: number, r = 1.5) => dot(s, px * k, py * k, r * k * 0.7),
	};
}

// The way on, at each level's right end: a shut door standing on the ground.
function exitDoor(s: Sheet, x: number, frame: string, leaf: string) {
	return part(s, () => {
		const arch: P[] = [[x + 121, GROUND], [x + 121, GROUND - 21], ...arc(x + 130, GROUND - 21, 9, 8, 180, 360, 12), [x + 139, GROUND]];
		const hole: P[] = [[x + 123.5, GROUND], [x + 123.5, GROUND - 20], ...arc(x + 130, GROUND - 20, 6.5, 6, 180, 360, 12), [x + 136.5, GROUND]];
		dab(s, arch, frame);
		loop(s, arch, 1.1);
		dab(s, hole, leaf);
		loop(s, hole, 0.9);
		for (const px of [127, 130, 133]) draw(s, [[x + px, GROUND - 22], [x + px, GROUND - 1]], 0.4);
		dot(s, x + 134.4, GROUND - 10, 0.8);
	});
}

const levels = sheet(81001);
let scenery = meadow(levels, 0);
scenery += cave(levels, W);
scenery += clouds(levels, 2 * W);
scenery += exitDoor(levels, 0, STONE, WOOD);
scenery += exitDoor(levels, W, DARK_WOOD, WOOD);
scenery += exitDoor(levels, 2 * W, BRASS, CLOUD);
write('hop-levels', finish(levels, `0 0 ${3 * W} ${H}`, [], scenery));

// The hero, 20 x 22, feet on y 22, facing right: stand, step, step, jump, ouch, knocked flat.
function hero(s: Sheet, x: number, i: number) {
	const g = scaled(s, x);
	const tilt = i === 4 ? -0.25 : 0;
	const at = (px: number, py: number): P => {
		const [dx, dy] = [px - 10, py - 13];
		return [x + 10 + dx * Math.cos(tilt) - dy * Math.sin(tilt), 13 + dx * Math.sin(tilt) + dy * Math.cos(tilt)];
	};
	if (i === 5) {
		const body = ellipse(x + 10, 18.5, 8.5, 3.6, 18);
		g.dab(body, LILAC);
		g.loop(body, 1);
		const scarf = box(x + 4, 19.5, x + 14, 21);
		g.dab(scarf, RED);
		g.loop(scarf, 0.6);
		for (const ex of [x + 9, x + 13]) {
			g.draw([[ex - 1, 16], [ex + 1, 18]], 0.6);
			g.draw([[ex + 1, 16], [ex - 1, 18]], 0.6);
		}
		const leaf: P[] = [[x + 3, 17], [x - 0.5, 14.5], [x + 1, 19]];
		g.dab(leaf, GREEN);
		g.loop(leaf, 0.6);
		return;
	}
	const feet: P[][] =
		i === 1 ? [ellipse(x + 6, 20.8, 2.6, 1.4, 10), ellipse(x + 14.5, 21, 2.6, 1.4, 10)]
		: i === 2 ? [ellipse(x + 8.5, 21, 2.6, 1.4, 10), ellipse(x + 11, 20.6, 2.6, 1.4, 10)]
		: i === 3 ? [ellipse(x + 7, 19.6, 2.4, 1.3, 10), ellipse(x + 13, 19.2, 2.4, 1.3, 10)]
		: [ellipse(x + 7.5, 21, 2.6, 1.4, 10), ellipse(x + 13, 21, 2.6, 1.4, 10)];
	for (const foot of feet) {
		g.dab(foot, DARK_WOOD);
		g.loop(foot, 0.7);
	}
	const leaf: P[] = [at(10, 5.5), at(8, 1.5), at(11.5, 0.5), at(13, 2.5), at(10.8, 5.5)];
	g.dab(leaf, GREEN);
	g.loop(leaf, 0.7);
	g.draw([at(10, 5.5), at(10.2, 7)], 0.6);
	const body = ellipse(x + 10, 13, 7, 7.2, 22).map(([px, py]) => at(px - x, py));
	g.dab(body, LILAC);
	g.loop(body, 1.1);
	const scarf: P[] = [at(3.6, 15.4), at(16.4, 15.4), at(16, 17.6), at(4, 17.6)];
	g.dab(scarf, RED);
	g.loop(scarf, 0.7);
	const tail: P[] = [at(5, 16.5), at(1, 18 + (i === 1 || i === 3 ? -2 : 0)), at(2, 19.5), at(6, 17.5)];
	g.dab(tail, RED);
	g.loop(tail, 0.6);
	if (i === 3) {
		g.draw([at(4, 12), at(0.5, 7)], 0.9);
		g.draw([at(16, 12), at(19, 7)], 0.9);
	} else {
		g.draw([at(3.4, 13), at(1.5, 15.5)], 0.9);
		g.draw([at(16.6, 13), at(18.5, 15.5)], 0.9);
	}
	if (i === 4) {
		for (const ex of [11, 15]) {
			g.draw([at(ex - 1.1, 9.5), at(ex + 1.1, 11.7)], 0.7);
			g.draw([at(ex + 1.1, 9.5), at(ex - 1.1, 11.7)], 0.7);
		}
		g.loop(ellipse(0, 0, 1, 1.2, 8).map(([px, py]) => at(13 + px, 13.6 + py)), 0.5);
		return;
	}
	for (const ex of [11.2, 15]) {
		const [cx, cy] = at(ex, 10.6);
		g.dot(cx, cy, 1.15);
	}
	g.draw([at(11.6, 13.4), at(13.2, 14.2), at(14.8, 13.4)], 0.6);
}
write('hop-hero', frames(81101, 40, 44, 6, (s, x, i) => part(s, () => hero(s, x / 2, i))));

// The things to bump, 20 x 20, resting on y 20 when on the ground: block, used block, crate, broken crate, chest, open chest, beetle, flat beetle, slime, flat slime, bird, flat bird, coin, key, heart.
function coin(g: ReturnType<typeof scaled>, cx: number, cy: number, r = 4.5) {
	const face = ellipse(cx, cy, r * 0.8, r, 16);
	g.dab(face, GOLD);
	g.loop(face, 0.9);
	g.loop(ellipse(cx, cy, r * 0.45, r * 0.62, 12), 0.5);
}

function thing(s: Sheet, x: number, i: number) {
	const g = scaled(s, x);
	if (i === 0 || i === 1) {
		const block = box(x + 3, 3, x + 17, 17);
		g.dab(block, i === 0 ? WOOD : DARK_WOOD);
		g.loop(block, 1.1);
		for (const [cx, cy] of [[5, 5], [15, 5], [5, 15], [15, 15]] as P[]) g.dot(x + cx, cy, 0.5);
		if (i === 0) coin(g, x + 10, 10, 3.6);
		else g.draw([[x + 6, 10], [x + 14, 10.3]], 0.6);
		return;
	}
	if (i === 2) {
		const crate = box(x + 2, 4, x + 18, 20);
		g.dab(crate, WOOD);
		g.loop(crate, 1.1);
		g.loop(box(x + 4, 6, x + 16, 18), 0.6);
		g.draw([[x + 4.5, 6.5], [x + 15.5, 17.5]], 0.9);
		g.draw([[x + 15.5, 6.5], [x + 4.5, 17.5]], 0.9);
		return;
	}
	if (i === 3) {
		for (const [a, b, w] of [[[x + 1, 19], [x + 12, 17], 2], [[x + 7, 20], [x + 19, 19.5], 2], [[x + 4, 16], [x + 10, 12], 1.6], [[x + 12, 16], [x + 17, 13], 1.6]] as [P, P, number][]) {
			const plank: P[] = [[a[0], a[1] - w], [b[0], b[1] - w], [b[0], b[1]], [a[0], a[1]]];
			g.dab(plank, WOOD);
			g.loop(plank, 0.8);
		}
		return;
	}
	if (i === 4 || i === 5) {
		const chest = box(x + 2, 10, x + 18, 20);
		g.dab(chest, DARK_WOOD);
		g.loop(chest, 1.1);
		if (i === 4) {
			const lid: P[] = [[x + 2, 10], ...arc(x + 10, 10, 8, 5, 180, 360, 10), [x + 18, 10]];
			g.dab(lid, WOOD);
			g.loop(lid, 1.1);
			const lock = box(x + 8.5, 9, x + 11.5, 13);
			g.dab(lock, BRASS);
			g.loop(lock, 0.7);
			g.dot(x + 10, 11, 0.4);
		} else {
			for (const [cx, cy] of [[7, 9], [11, 8], [14.5, 9.5], [9, 6]] as P[]) coin(g, x + cx, cy, 2.4);
			const lid: P[] = [[x + 2, 10], [x + 0.5, 1], [x + 3, 0.5], [x + 4, 10]];
			g.dab(lid, WOOD);
			g.loop(lid, 1);
		}
		g.draw([[x + 2, 14], [x + 18, 14.2]], 0.6);
		return;
	}
	if (i === 6 || i === 7) {
		const flat = i === 7;
		const shell = flat ? ellipse(x + 10, 18.4, 8.5, 2.2, 16) : [...arc(x + 10, 17, 7.5, 7, 180, 360, 14), [x + 17.5, 17.5], [x + 2.5, 17.5]];
		for (const lx of [5, 9, 13]) g.draw(flat ? [[x + lx, 19.5], [x + lx - 2, 20]] : [[x + lx, 17], [x + lx - 1.5, 20]], 0.6);
		const head = ellipse(x + 17.5, flat ? 19 : 15.5, 2.4, flat ? 1.2 : 2.2, 10);
		g.dab(head, '#4a475f');
		g.loop(head, 0.7);
		g.dab(shell, RED);
		g.loop(shell, 1);
		if (!flat) {
			g.draw([[x + 10, 10], [x + 10, 17]], 0.6);
			for (const [sx, sy] of [[7, 13], [13, 12.5], [8, 16], [12.5, 15.8]] as P[]) g.dot(x + sx, sy, 0.8);
			g.draw([[x + 18, 13.5], [x + 19.5, 11]], 0.5);
		}
		return;
	}
	if (i === 8 || i === 9) {
		const flat = i === 9;
		const blob: P[] = flat ? ellipse(x + 10, 18.6, 9, 1.8, 16) : [[x + 2, 20], [x + 3, 14], ...arc(x + 10, 13, 7, 7.5, 200, 340, 12), [x + 17, 14], [x + 18, 20]];
		g.dab(blob, SLIME);
		g.loop(blob, 1);
		if (!flat) {
			const eye = ellipse(x + 12, 11.5, 2, 2.2, 10);
			g.dab(eye, '#fff');
			g.loop(eye, 0.5);
			g.dot(x + 12.6, 11.8, 0.8);
			g.draw([[x + 8, 16], [x + 10, 15.4], [x + 12, 16]], 0.5);
		}
		return;
	}
	if (i === 10 || i === 11) {
		const flat = i === 11;
		const bodyPts = flat ? ellipse(x + 10, 18.4, 8, 2.4, 16) : ellipse(x + 10, 12.5, 6.5, 5.5, 16);
		if (!flat) for (const lx of [8, 12]) g.draw([[x + lx, 17.5], [x + lx, 20], [x + lx + 1.5, 20]], 0.6);
		g.dab(bodyPts, STONE);
		g.loop(bodyPts, 1);
		if (!flat) {
			const wing: P[] = [[x + 6, 12], [x + 11, 11], [x + 9, 15.5]];
			g.dab(wing, '#a9a3b4');
			g.loop(wing, 0.6);
			g.dot(x + 13.5, 10.5, 0.7);
			const beak: P[] = [[x + 16.2, 11.5], [x + 19, 12.5], [x + 16, 13.4]];
			g.dab(beak, GOLD);
			g.loop(beak, 0.5);
		}
		return;
	}
	if (i === 12) return coin(g, x + 10, 10, 5.5);
	if (i === 13) {
		const ring = ellipse(x + 6, 10, 3.6, 3.6, 14);
		g.dab(ring, BRASS);
		g.loop(ring, 1);
		g.loop(ellipse(x + 6, 10, 1.5, 1.5, 10), 0.6);
		const shaft = box(x + 9.4, 9, x + 18, 11);
		g.dab(shaft, BRASS);
		g.loop(shaft, 0.8);
		for (const tx of [14, 16.5]) {
			const tooth = box(x + tx, 11, x + tx + 1.4, 13.6);
			g.dab(tooth, BRASS);
			g.loop(tooth, 0.6);
		}
		return;
	}
	const heart: P[] = [[x + 10, 17], ...arc(x + 6.6, 8, 3.8, 3.8, 135, 335, 10), ...arc(x + 13.4, 8, 3.8, 3.8, 205, 405, 10)];
	g.dab(heart, PINK);
	g.loop(heart, 1);
}
// Each thing sits in a 20 x 64 column cell: things in the air at the top, things on the ground at the bottom; coin, key and heart are followed by an empty frame for when they are taken.
const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, -1, 13, -1, 14, -1];
write(
	'hop-things',
	frames(81201, 40, 128, cells.length, (s, x, i) => {
		const drawing = cells[i]!;
		if (drawing < 0) return '';
		const drawn = part(s, () => thing(s, x / 2, drawing));
		const drop = drawing >= 2 && drawing <= 11 ? 88 : drawing >= 12 ? 40 : 0;
		return `<g transform="translate(0 ${drop})">${drawn}</g>`;
	}),
);

// The exit door, 20 x 30, standing on y 30: meadow shut and open, cave shut and open, clouds shut and open.

// The HUD's icons, 12 x 12: a coin, a heart, an empty heart, the key, an empty key slot.
write(
	'hop-hud',
	frames(81401, 24, 24, 5, (s, xx, i) => {
		const x = xx / 2;
		const g = scaled(s, x);
		if (i === 2 || i === 4) {
			const shape: P[] = i === 2
				? [[x + 6, 10.5], ...arc(x + 4, 5, 2.4, 2.4, 135, 335, 8), ...arc(x + 8, 5, 2.4, 2.4, 205, 405, 8)]
				: [...ellipse(x + 3.6, 6, 2.2, 2.2, 10), [x + 6, 6], [x + 11, 6], [x + 11, 7.3], [x + 6, 7.3]];
			g.loop(shape, 0.6);
			return '';
		}
		return part(s, () => {
			if (i === 0) {
				const face = ellipse(x + 6, 6, 3.6, 4.6, 14);
				g.dab(face, GOLD);
				g.loop(face, 0.8);
				g.loop(ellipse(x + 6, 6, 1.6, 2.6, 10), 0.4);
				return;
			}
			if (i === 1) {
				const heart: P[] = [[x + 6, 10.5], ...arc(x + 4, 5, 2.4, 2.4, 135, 335, 8), ...arc(x + 8, 5, 2.4, 2.4, 205, 405, 8)];
				g.dab(heart, PINK);
				g.loop(heart, 0.8);
				return;
			}
			const ring = ellipse(x + 3.6, 6, 2.2, 2.2, 10);
			g.dab(ring, BRASS);
			g.loop(ring, 0.8);
			const shaft = box(x + 5.6, 5.3, x + 11, 6.9);
			g.dab(shaft, BRASS);
			g.loop(shaft, 0.6);
			g.draw([[x + 9, 6.9], [x + 9, 8.8]], 0.7);
		});
	}),
);

// The HUD's hearts, 36 x 12: none, one, two and three of three full.
write(
	'hop-hearts',
	frames(81501, 72, 24, 4, (s, xx, n) => {
		let marks = '';
		for (let k = 0; k < 3; k++) {
			const x = xx / 2 + k * 12;
			const g = scaled(s, x);
			const heart: P[] = [[x + 6, 10.5], ...arc(x + 4, 5, 2.4, 2.4, 135, 335, 8), ...arc(x + 8, 5, 2.4, 2.4, 205, 405, 8)];
			if (k < n)
				marks += part(s, () => {
					g.dab(heart, PINK);
					g.loop(heart, 0.8);
				});
			else g.loop(heart, 0.6);
		}
		return marks;
	}),
);
