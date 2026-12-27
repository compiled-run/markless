// The tumbleweed for Shared "stays while the user moves between pages": three dusty streets, the weed, what it snags, and its tracks.
// Run from website/: node --experimental-strip-types scripts/example-art/spages2-tumbleweed.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const STRAW = '#e4c070';
const WOOD = '#d9b68a';
const STEEL = '#c9c5bd';
const SOCK = '#a9cdea';
const FEATHER = '#f3efe4';
const WATER = '#9fcbe6';

// The street is 200 x 100; the ground line is at y 88.
const GROUND = 88;
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function random(seed: number) {
	let n = seed;
	return () => {
		n = (n * 16807) % 2147483647;
		return n / 2147483647;
	};
}

/** The ground, pebbles and grass tufts every street has. */
function road(s: Sheet, x: number, n: number) {
	draw(s, [[x, GROUND], [x + 200, GROUND]], 1.5);
	shade(s, box(x + 2, GROUND + 2, x + 198, GROUND + 10), -0.9, 3.2);
	const r = random(91 + n * 7);
	for (let i = 0; i < 7; i++) {
		const px = x + 8 + r() * 184;
		loop(s, ellipse(px, GROUND + 4 + r() * 5, 1.6 + r(), 1, 8), 0.6);
	}
	for (let i = 0; i < 4; i++) {
		const tx = x + 12 + r() * 176;
		draw(s, [[tx - 2, GROUND], [tx - 3, GROUND - 4]], 0.6);
		draw(s, [[tx, GROUND], [tx + 0.5, GROUND - 5]], 0.6);
		draw(s, [[tx + 2, GROUND], [tx + 3.5, GROUND - 3.5]], 0.6);
	}
}

/** A hitching rail: two posts and a bar. */
function rail(s: Sheet, x: number): string {
	const posts = [box(x + 150, 62, x + 155, GROUND), box(x + 185, 62, x + 190, GROUND)];
	const bar = box(x + 146, 64, x + 194, 69);
	return onAccent(s, () => {
		for (const post of [...posts, bar]) {
			dab(s, post, WOOD);
			loop(s, post, 1.1);
		}
		draw(s, [[x + 149, 66.5], [x + 191, 66.5]], 0.4);
	});
}

/** A water trough on legs. */
function trough(s: Sheet, x: number): string {
	const tub: P[] = [[x + 140, 64], [x + 192, 64], [x + 188, 80], [x + 144, 80]];
	const water: P[] = [[x + 142, 66], [x + 190, 66], [x + 189.4, 69], [x + 142.6, 69]];
	return onAccent(s, () => {
		dab(s, tub, WOOD);
		dab(s, water, WATER);
		loop(s, tub, 1.3);
		draw(s, [[x + 144, 72], [x + 188, 72]], 0.5);
		draw(s, [[x + 146, 80], [x + 146, GROUND]], 1.3);
		draw(s, [[x + 186, 80], [x + 186, GROUND]], 1.3);
	});
}

/** The end of town: a fence across the street's right side. */
function fence(s: Sheet, x: number): string {
	return onAccent(s, () => {
		const planks = [168, 178, 188].map((px) => [...arc(x + px + 4, 52, 4, 3, 180, 360, 6), [x + px + 8, GROUND], [x + px, GROUND]] as P[]);
		const bars = [box(x + 164, 58, x + 200, 63), box(x + 164, 76, x + 200, 81)];
		for (const plank of planks) dab(s, plank, WOOD);
		for (const bar of bars) dab(s, bar, WOOD);
		for (const plank of planks) loop(s, plank, 1.2);
		for (const bar of bars) loop(s, bar, 1);
	});
}

function streets(): string {
	const s = sheet(7101);
	road(s, 0, 1);
	road(s, 200, 2);
	road(s, 400, 3);
	const marks = rail(s, 0) + trough(s, 200) + fence(s, 400);
	return finish(s, '0 28 600 72', [], marks);
}

/** The weed, 120 x 120: a loose ball of dry curling stems. */
function weed(): string {
	const s = sheet(7201);
	const r = random(4242);
	const ball = ellipse(60, 60, 52, 50, 36);
	const marks = onAccent(s, () => {
		dab(s, ball, STRAW);
		for (let i = 0; i < 30; i++) {
			const a = r() * Math.PI * 2;
			const d = 8 + r() * 26;
			const cx = 60 + Math.cos(a) * d;
			const cy = 60 + Math.sin(a) * d;
			const rad = 12 + r() * 20;
			const from = r() * 360;
			const pts = arc(cx, cy, rad, rad * (0.7 + r() * 0.4), from, from + 120 + r() * 140, 14).filter(
				([x, y]) => Math.hypot(x - 60, y - 60) < 52,
			);
			if (pts.length > 2) draw(s, pts, 1.4 + r() * 1.2);
		}
		for (let i = 0; i < 14; i++) {
			const a = (i / 14) * Math.PI * 2 + r() * 0.3;
			const bend = a + 0.12 + r() * 0.1;
			draw(s, [[60 + Math.cos(a) * 44, 60 + Math.sin(a) * 43], [60 + Math.cos(bend) * 57, 60 + Math.sin(bend) * 56]], 1.2);
		}
	});
	return finish(s, '0 0 120 120', [ball], marks);
}

/** A horseshoe, 60 x 60, open end down, washed in short pieces so the gap stays paper. */
function horseshoe(): string {
	const s = sheet(7301);
	const outer = arc(30, 27, 25, 24, 150, 390, 24);
	const inner = arc(30, 27, 14, 13, 390, 150, 18);
	const shoe: P[] = [...outer, [49, 54], [40, 54], ...inner, [20, 54], [11, 54]];
	const marks = onAccent(s, () => {
		for (let i = 0; i < 6; i++) {
			const a0 = 150 + i * 40;
			const a1 = a0 + 42;
			dab(s, [...arc(30, 27, 24, 23, a0, a1, 4), ...arc(30, 27, 15, 14, a1, a0, 4)], STEEL);
		}
		dab(s, [[12, 40], [21, 40], [20, 54], [11, 54]], STEEL);
		dab(s, [[39, 40], [48, 40], [49, 54], [40, 54]], STEEL);
		loop(s, shoe, 2.2);
		for (const a of [165, 205, 245, 295, 335, 375]) {
			const t = (a * Math.PI) / 180;
			dot(s, 30 + Math.cos(t) * 19.5, 27 + Math.sin(t) * 18.5, 1.5);
		}
	});
	return finish(s, '0 0 60 60', [shoe], marks);
}

/** A striped sock, 60 x 60, toe to the right. */
function sock(): string {
	const s = sheet(7401);
	const shape: P[] = [[13, 4], [30, 4], [30, 32], [44, 33], [54, 40], [52, 55], [24, 55], [13, 45]];
	const marks = onAccent(s, () => {
		dab(s, shape, SOCK);
		for (const y of [10, 17]) dab(s, [[13.5, y], [29.5, y], [29.5, y + 3.5], [13.5, y + 3.5]], '#f19a9a');
		loop(s, shape, 2.2);
		for (const y of [10, 13.5, 17, 20.5]) draw(s, [[14, y], [29.5, y]], 1);
		draw(s, [...arc(46, 48, 7, 6, 200, 330, 8)], 1.2);
	});
	return finish(s, '0 0 60 60', [shape], marks);
}

/** A long feather, 60 x 60, lying on the diagonal. */
function feather(): string {
	const s = sheet(7501);
	const vane: P[] = [[9, 50], [14, 33], [28, 17], [52, 6], [44, 25], [27, 42]];
	const marks = onAccent(s, () => {
		dab(s, vane, FEATHER);
		loop(s, vane, 1.8);
		draw(s, [[12, 44], [17, 40], [32, 23], [51, 7]], 1.8);
		for (const [x, y] of [[20, 37], [29, 27], [38, 18]] as P[]) {
			draw(s, [[x, y], [x - 7, y - 3]], 0.9);
			draw(s, [[x, y], [x + 3, y + 7]], 0.9);
		}
	});
	draw(s, [[3, 57], [12, 45]], 1.8);
	return finish(s, '0 0 60 60', [vane], marks);
}

/** A scuffed patch of dust the weed leaves on the street, 20 x 10, tiled along its path. */
function tracks(): string {
	const s = sheet(7601);
	draw(s, arc(5, 9.5, 4, 3.6, 195, 345, 7), 1.3);
	draw(s, arc(14.5, 9.5, 3, 2.8, 190, 350, 7), 1.2);
	dot(s, 9.8, 4.8, 0.8);
	dot(s, 18.5, 5.5, 0.6);
	return finish(s, '0 0 20 10', []);
}

write('spages2-weed-streets', streets());
write('spages2-weed', weed());
write('spages2-weed-horseshoe', horseshoe());
write('spages2-weed-sock', sock());
write('spages2-weed-feather', feather());
write('spages2-weed-tracks', tracks());
