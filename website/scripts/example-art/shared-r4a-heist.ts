// A museum at night for the Shared "pages" round 4a: three 160 x 130 rooms (paintings, jewels, the dinosaur hall) with their laser beams on the floor, the burglar, the guard, the things to lift and the sack they go in.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-r4a-heist.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, frames, part } from './shared-kit.ts';

const W = 160;
const H = 130;
const FLOOR = 70;

const WOOD = '#c99a6a';
const GOLD = '#e8c25a';
const BONE = '#f1ead8';
const STONE = '#c7c2cf';
const GEM = '#8fd3e8';
const SACK = '#c9a77c';
const LASER = '#ff4d5e';
const SKIN = '#f2c9a5';

// Each room's floor beams, as [x1, y1, x2, y2] in room units; the code tests a step against the same lines.
export const BEAMS: Record<string, number[][]> = {
	gallery: [[44, 70, 44, 104], [104, 130, 104, 86]],
	jewels: [[62, 86, 98, 86], [62, 86, 62, 116], [98, 86, 98, 116]],
	dinos: [[46, 70, 76, 110], [114, 130, 132, 94]],
};

function arch(s: Sheet, x: number, fill: string) {
	const outer: P[] = [[x, FLOOR], [x, 40], ...arc(x + 10, 40, 10, 10, 180, 360, 12), [x + 20, FLOOR]];
	const inner: P[] = [[x + 3, FLOOR], [x + 3, 41], ...arc(x + 10, 41, 7, 7, 180, 360, 12), [x + 17, FLOOR]];
	dab(s, outer, fill);
	loop(s, outer, 1.1);
	dab(s, inner, '#3d3b4a');
	loop(s, inner, 0.8);
}

function room(s: Sheet, x: number, name: string) {
	let m = '';
	draw(s, [[x, FLOOR], [x + W, FLOOR + 0.3]], 1.3);
	for (let k = 0; k <= 8; k++) draw(s, [[x + 80 + (k - 4) * 14, FLOOR], [x + 80 + (k - 4) * 26, H]], 0.4);
	for (const y of [84, 102]) draw(s, [[x, y], [x + W, y + 0.3]], 0.4);
	draw(s, [[x, 12], [x + W, 12.3]], 0.8);
	shade(s, box(x, 0, x + W, 11), -0.8, 4);
	if (name === 'dinos') {
		const spine: P[] = arc(x + 84, 44, 34, 14, 200, 340, 14);
		draw(s, spine, 2.4);
		for (let k = 0; k < 9; k++) {
			const [rx, ry] = spine[2 + k] ?? [0, 0];
			draw(s, [[rx, ry], [rx + 1, ry + 10]], 1);
		}
		for (const lx of [64, 76, 96, 106]) draw(s, [[x + lx, 50], [x + lx - 2, 60], [x + lx + 1, FLOOR - 1]], 1.4);
		draw(s, [[x + 50, 44], [x + 34, 52], [x + 24, 62]], 1.6);
		m += part(s, () => {
			const skull: P[] = [[x + 116, 34], [x + 132, 30], [x + 138, 36], [x + 132, 42], [x + 118, 42]];
			dab(s, skull, BONE);
			loop(s, skull, 1.1);
			dot(s, x + 128, 35, 1);
		});
	}
	// The guard's stool, under his sprite at x 130, feet on 112; its legs in page ink so they show on the dark floor.
	for (const lx of [124.5, 135.5]) draw(s, [[x + lx, 104], [x + lx + (lx < 130 ? -0.6 : 0.6), 112]], 1.1);
	m += part(s, () => {
		const stool = box(x + 123, 102, x + 137, 104.5);
		dab(s, stool, WOOD);
		loop(s, stool, 0.9);
		arch(s, x + 2, STONE);
		arch(s, x + 138, STONE);
		const lamp: P[] = [[x + 74, 12], [x + 86, 12], [x + 84, 17], [x + 76, 17]];
		dab(s, lamp, YELLOW);
		loop(s, lamp, 0.8);
		if (name === 'gallery') {
			for (const [fx, w, h, c] of [[30, 22, 18, BLUE], [110, 18, 24, GREEN]] as const) {
				const frame = box(x + fx, 26, x + fx + w, 26 + h);
				dab(s, frame, GOLD);
				loop(s, frame, 1.1);
				const canvas = box(x + fx + 3, 29, x + fx + w - 3, 23 + h);
				dab(s, canvas, c);
				loop(s, canvas, 0.6);
			}
			const rope: P[] = arc(x + 80, 54, 22, 6, 0, 180, 10);
			draw(s, rope, 0.7);
		}
		if (name === 'jewels') {
			for (const cx of [32, 128]) {
				const caseBox = box(x + cx - 9, 36, x + cx + 9, 56);
				dab(s, caseBox, '#e3eef4');
				loop(s, caseBox, 1);
				const crown: P[] = [[x + cx - 5, 52], [x + cx - 5, 45], [x + cx - 2, 48], [x + cx, 43], [x + cx + 2, 48], [x + cx + 5, 45], [x + cx + 5, 52]];
				dab(s, crown, GOLD);
				loop(s, crown, 0.7);
				const stand = box(x + cx - 6, 56, x + cx + 6, FLOOR);
				dab(s, stand, STONE);
				loop(s, stand, 0.9);
			}
		}
	});
	m += part(s, () => {
		for (const [x1, y1, x2, y2] of BEAMS[name] ?? []) {
			const len = Math.hypot(x2 - x1, y2 - y1);
			const [nx, ny] = [(-(y2 - y1) / len) * 1.1, ((x2 - x1) / len) * 1.1];
			const beam: P[] = [[x + x1 + nx, y1 + ny], [x + x2 + nx, y2 + ny], [x + x2 - nx, y2 - ny], [x + x1 - nx, y1 - ny]];
			dab(s, beam, LASER);
			for (const [ex, ey] of [[x1, y1], [x2, y2]] as P[]) {
				const emitter = box(x + ex - 2, ey - 2, x + ex + 2, ey + 2);
				dab(s, emitter, '#4a475f');
				loop(s, emitter, 0.6);
			}
		}
	});
	return m;
}

const rooms = sheet(91001);
let marks = room(rooms, 0, 'gallery');
marks += room(rooms, W, 'jewels');
marks += room(rooms, 2 * W, 'dinos');
write('heist-rooms', finish(rooms, `0 0 ${3 * W} ${H}`, [], marks));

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

// The burglar, 24 x 36, feet on 36, facing right: standing, and two tiptoe steps.
write(
	'heist-burglar',
	frames(91101, 48, 72, 3, (s, x, i) => {
		const arms = big(s, x);
		arms.draw([[17, 16], [21, 21], [20, 24]], 1.3);
		arms.draw([[7, 16], [4, 21], [5, 24]], 1.3);
		return part(s, () => {
			const g = big(s, x);
			const lift = i === 1 ? [-2, 0] : i === 2 ? [0, -2] : [0, 0];
			for (const [k, fx] of [[0, 9], [1, 15]] as const) {
				const up = lift[k] ?? 0;
				const leg = box(fx - 1.5, 26, fx + 1.5, 33 + up);
				g.dab(leg, '#3d3b4a');
				g.loop(leg, 0.7);
				const shoe = ellipse(fx + 1, 34 + up, 2.6, 1.4, 10);
				g.dab(shoe, '#2d2a24');
				g.loop(shoe, 0.6);
			}
			const body: P[] = [[7, 14], [17, 14], [18, 27], [6, 27]];
			g.dab(body, '#f4f1ea');
			g.loop(body, 1);
			for (const y of [17, 20, 23, 26]) g.draw([[6.5, y], [17.5, y]], 1.2);
			const head = ellipse(12, 9, 5.5, 5.5, 18);
			g.dab(head, SKIN);
			g.loop(head, 1);
			const mask = box(7, 7, 17.5, 10.5);
			g.dab(mask, '#2d2a24');
			g.dot(10.5, 8.8, 0.7);
			g.dot(15, 8.8, 0.7);
			const beanie: P[] = [[6.5, 7], ...arc(12, 7, 5.5, 5.5, 180, 360, 10), [17.5, 7]];
			g.dab(beanie, '#3d3b4a');
			g.loop(beanie, 0.9);
			g.draw([[10.5, 12.6], [13.5, 12.8]], 0.6);
		});
	}),
);

// The sack on the burglar's back, 22 x 26, from flat and empty to three things deep.
write(
	'heist-sack',
	frames(91201, 44, 52, 4, (s, x, i) =>
		part(s, () => {
			const g = big(s, x);
			const r = 5 + i * 1.5;
			const bag: P[] = [[9, 9], [13, 9], ...arc(11, 25 - r, r, r, -60, 240, 20)];
			g.dab(bag, SACK);
			g.loop(bag, 1);
			const tie = box(8.5, 8, 13.5, 10);
			g.dab(tie, '#8b6a4e');
			g.loop(tie, 0.6);
			for (let k = 0; k < i; k++) g.draw([[6 + k * 4, 20], [8 + k * 4, 23]], 0.5);
		}),
	),
);

// The things to lift, 20 x 20 each, then how each pokes out of the sack: a painting, a gem, an egg.
function painting(g: ReturnType<typeof big>, cx: number, cy: number, k: number, tilt = 0) {
	const t = (px: number, py: number): P => [cx + px * k * Math.cos(tilt) - py * k * Math.sin(tilt), cy + px * k * Math.sin(tilt) + py * k * Math.cos(tilt)];
	const frame = [t(-8, -6), t(8, -6), t(8, 6), t(-8, 6)];
	g.dab(frame, GOLD);
	g.loop(frame, 1);
	const canvas = [t(-6, -4), t(6, -4), t(6, 4), t(-6, 4)];
	g.dab(canvas, BLUE);
	g.loop(canvas, 0.5);
	g.draw([t(-6, 2), t(-2, -1), t(1, 1), t(6, -2)], 0.5);
}
function gem(g: ReturnType<typeof big>, cx: number, cy: number, k: number) {
	const stone: P[] = [[cx - 5 * k, cy - 2 * k], [cx - 2 * k, cy - 5 * k], [cx + 2 * k, cy - 5 * k], [cx + 5 * k, cy - 2 * k], [cx, cy + 5 * k]];
	g.dab(stone, GEM);
	g.loop(stone, 0.9);
	g.draw([[cx - 5 * k, cy - 2 * k], [cx + 5 * k, cy - 2 * k]], 0.5);
	g.draw([[cx - 2 * k, cy - 2 * k], [cx, cy + 5 * k], [cx + 2 * k, cy - 2 * k]], 0.4);
}
function egg(g: ReturnType<typeof big>, cx: number, cy: number, k: number) {
	const shell = ellipse(cx, cy, 4.5 * k, 6 * k, 18);
	g.dab(shell, BONE);
	g.loop(shell, 1);
	for (const [sx, sy] of [[-1.5, -2], [2, 1], [-1, 3]] as P[]) g.dot(cx + sx * k, cy + sy * k, 0.5);
	g.draw([[cx - 3 * k, cy - 1 * k], [cx - 1 * k, cy + 1 * k], [cx + 1 * k, cy - 1.5 * k]], 0.5);
}
write(
	'heist-things',
	frames(91301, 40, 40, 6, (s, x, i) =>
		part(s, () => {
			const g = big(s, x);
			if (i === 0) painting(g, 10, 10, 1);
			if (i === 1) {
				const stand = box(5, 12, 15, 20);
				g.dab(stand, STONE);
				g.loop(stand, 0.9);
				gem(g, 10, 7, 0.9);
			}
			if (i === 2) {
				const nest: P[] = arc(10, 15, 7, 4, 0, 180, 10);
				g.dab([...nest, [3, 15]], '#b98a5e');
				g.loop([...nest, [3, 15]], 0.8);
				egg(g, 10, 10, 1);
			}
			if (i === 3) painting(g, 10, 12, 0.8, -0.35);
			if (i === 4) gem(g, 10, 13, 0.8);
			if (i === 5) egg(g, 10, 12, 0.8);
		}),
	),
);

// The guard, 28 x 36, feet on 36, facing right: asleep on the room's stool, standing with his torch, mid-stride, and swinging the torch down.
const GUARD = '#7f8fb8';
const CAP = '#4a5a8a';
write(
	'heist-guard',
	frames(91401, 56, 72, 4, (s, x, i) => {
		const lines = big(s, x);
		if (i === 0) {
			for (const lx of [10, 18]) lines.draw([[lx, 26], [lx + 2, 32], [lx + 2, 35]], 1.6);
		} else {
			lines.draw(i === 3 ? [[20, 15], [23, 9], [22, 4]] : [[20, 15], [25, 12]], 1.4);
			lines.draw(i === 2 ? [[8, 15], [4, 20]] : [[8, 15], [3, 10]], 1.4);
		}
		return part(s, () => {
			const g = big(s, x);
			if (i === 0) {
				const body: P[] = [[8, 14], [20, 14], [21, 26], [7, 26]];
				g.dab(body, GUARD);
				g.loop(body, 1);
				const head = ellipse(14, 11, 5, 4.6, 16);
				g.dab(head, SKIN);
				g.loop(head, 1);
				const cap: P[] = [[9, 9], [10, 5], [18, 5], [19, 9], [21, 10], [8, 10]];
				g.dab(cap, CAP);
				g.loop(cap, 0.9);
				g.draw([[11, 12], [13, 12.5]], 0.6);
				g.draw([[15, 12], [17, 12.5]], 0.6);
				g.draw([[13, 14.5], [15, 14.5]], 0.5);
				const cloud = ellipse(24, 5, 4, 3.4, 14);
				g.dab(cloud, '#e3eef4');
				g.loop(cloud, 0.6);
				for (const [zx, zy, k] of [[21.6, 4.2, 1.1], [24.6, 3, 1.5]] as const) g.draw([[zx, zy], [zx + 2 * k, zy], [zx, zy + 2 * k], [zx + 2 * k, zy + 2 * k]], 0.7);
				return;
			}
			const legs: P[][] =
				i === 2
					? [[[8.5, 26], [11.5, 26], [9, 35], [6, 35]], [[16.5, 26], [19.5, 26], [22.5, 35], [19.5, 35]]]
					: [box(8.5, 26, 11.5, 35), box(15.5, 26, 18.5, 35)];
			for (const leg of legs) {
				g.dab(leg, '#3d4a6e');
				g.loop(leg, 0.7);
			}
			const body: P[] = [[8, 13], [20, 13], [21, 27], [7, 27]];
			g.dab(body, GUARD);
			g.loop(body, 1);
			const torch = i === 3 ? box(20.5, 0.5, 23.5, 4.5) : box(24, 10, 27, 13);
			g.dab(torch, GOLD);
			g.loop(torch, 0.6);
			const head = ellipse(14, 9, 5, 4.6, 16);
			g.dab(head, SKIN);
			g.loop(head, 1);
			const cap: P[] = [[9, 7], [10, 3], [18, 3], [19, 7], [21, 8], [8, 8]];
			g.dab(cap, CAP);
			g.loop(cap, 0.9);
			const eyes = [ellipse(12, 9, 1.2, 1.4, 8), ellipse(16, 9, 1.2, 1.4, 8)];
			for (const e of eyes) {
				g.dab(e, '#fff');
				g.loop(e, 0.5);
			}
			g.dot(12.4, 9.2, 0.5);
			g.dot(16.4, 9.2, 0.5);
			if (i === 3) {
				g.draw([[10.5, 6.6], [13, 7.6]], 0.6);
				g.draw([[15, 7.6], [17.5, 6.6]], 0.6);
			}
			const mouth = i === 3 ? box(12.5, 11.8, 15.5, 13.2) : ellipse(14, 12.4, 1.2, 1, 8);
			g.dab(mouth, '#3d3b4a');
		});
	}),
);
void RED;

// Each room's prize where it stands, on a sheet the size of the room: the painting on the wall, the gem on its stand, the egg in its nest.
function plain(s: Sheet, x0: number) {
	const sc = (pts: P[]) => pts.map(([px, py]) => [x0 + px, py] as P);
	return {
		dab: (pts: P[], c: string) => dab(s, sc(pts), c),
		loop: (pts: P[], w?: number) => loop(s, sc(pts), w),
		draw: (pts: P[], w?: number) => draw(s, sc(pts), w),
		dot: (px: number, py: number, r = 1) => dot(s, x0 + px, py, r * 0.8),
	};
}
write(
	'heist-loot',
	frames(91501, W, H, 3, (s, x, i) =>
		part(s, () => {
			const g = plain(s, x);
			if (i === 0) painting(g, 80, 42, 1.3);
			if (i === 1) {
				const stand = box(73, 90, 87, 102);
				g.dab(stand, STONE);
				g.loop(stand, 0.9);
				gem(g, 80, 84, 1.2);
			}
			if (i === 2) {
				const nest: P[] = [...arc(66, 121, 9, 4, 0, 180, 10), [57, 121]];
				g.dab(nest, '#b98a5e');
				g.loop(nest, 0.8);
				egg(g, 66, 115, 1.1);
			}
		}),
	),
);
