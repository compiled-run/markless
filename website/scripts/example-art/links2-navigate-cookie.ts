// The fortune cookie for Links "your function can change the page": the plate, the cookie's two halves, the paper inside and the slip read out.
// Run from website/: node --experimental-strip-types scripts/example-art/links2-navigate-cookie.ts
import { dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const GOLD = '#f3c77e';
const TOAST = '#e0a35c';
const PLATE = '#cfe1ee';
const WHITE = '#fbf7ee';

// A Catmull-Rom curve through the points, so a shape is a few hand-placed points.
function smooth(points: P[], closed = false, steps = 6): P[] {
	const n = points.length;
	const at = (i: number) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
	const out: P[] = [];
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const t2 = t * t;
			const t3 = t2 * t;
			const c = (a: number, b: number, d: number, e: number) =>
				0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (-a + 3 * b - 3 * d + e) * t3);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	if (!closed) out.push(points[n - 1]);
	return out;
}

const mirror = (points: P[]): P[] => points.map(([x, y]) => [120 - x, y] as P);

// The cookie is 120 x 72, front on: a dome folded down to two tips, pinched along a crease at x 60 where it breaks.
const CREASE: P[] = smooth([[60, 8], [56.5, 20], [58.5, 30], [60, 41]]);
const RIM: P[] = smooth([[60, 8], [44, 9], [24, 17], [10, 32], [5, 50], [7, 57], [18, 60], [34, 60], [48, 53], [60, 41]]);
const FLAP: P[] = smooth([[8, 48], [22, 50], [38, 48.5], [50, 41], [59, 33]]);
const UNDER: P[] = [...FLAP, ...[...RIM].slice(-34).reverse().slice(0, 30)];
function half(side: 'left' | 'right', seed: number): string {
	const s = sheet(seed);
	const flip = side === 'right' ? mirror : (points: P[]) => points;
	const body = [...flip(RIM), ...[...CREASE].reverse()];
	const marks = onAccent(s, () => {
		dab(s, body, GOLD);
		dab(s, flip(UNDER), TOAST);
		loop(s, body, 1.7);
		draw(s, flip(FLAP), 1.2);
		shade(s, flip(UNDER), 0.9, 2);
		if (side === 'left') shade(s, [...CREASE, [53, 40], [52, 24], [54, 12]], -0.9, 1.8);
		shade(s, flip([[12, 30], [22, 20], [30, 18], [20, 30], [14, 42]]), -0.9, 2.8);
		for (const [x, y] of [[24, 36], [34, 28], [18, 42], [42, 19], [40, 38]] as const) dot(s, side === 'right' ? 120 - x : x, y, 0.55);
	});
	return finish(s, '0 0 120 72', [body], marks);
}

// The paper inside, 120 x 72 like the halves so it lines up with them: a strip across the crease.
function paper(): string {
	const s = sheet(6301);
	const strip: P[] = [[47, 25], [73, 24], [73.5, 30.5], [47.5, 31.5]];
	const marks = onAccent(s, () => {
		dab(s, strip, WHITE);
		loop(s, strip, 1);
		draw(s, [[51, 28], [63, 27.6]], 0.6);
	});
	return finish(s, '0 0 120 72', [strip], marks);
}

// The plate is 200 x 150 in the scene, seen a little from above; with crumbs once a cookie has been broken on it.
function plate(crumbs: boolean): string {
	const s = sheet(crumbs ? 6411 : 6401);
	const rim = ellipse(100, 108, 97, 24, 64);
	const well = ellipse(100, 107, 72, 15, 48);
	const marks = onAccent(s, () => {
		dab(s, rim, PLATE);
		loop(s, rim, 1.7);
		loop(s, well, 1.1);
		loop(s, ellipse(100, 108, 88, 20, 56), 0.6);
		shade(s, [...ellipse(100, 108, 97, 24, 64).slice(4, 29), [30, 124], [100, 129], [170, 124]], -0.9, 2.6);
		if (crumbs)
			for (const [x, y, r] of [[38, 110, 1.6], [46, 114, 1], [160, 108, 1.8], [168, 113, 1.1], [150, 116, 0.9], [60, 117, 1.2], [176, 107, 0.8]] as const) {
				dab(s, ellipse(x, y, r * 1.6, r, 8), TOAST);
				loop(s, ellipse(x, y, r * 1.6, r, 8), 0.6);
			}
	});
	draw(s, [[8, 128], [16, 131], [100, 135], [184, 131], [192, 128]], 0.8);
	return finish(s, '0 0 200 150', [rim], marks);
}

// The slip read out, 124 x 34, a little wavy like a real one.
function slip(): string {
	const s = sheet(6501);
	const edge: P[] = [...smooth([[2, 4], [40, 2.4], [84, 3.6], [122, 2.2]]), ...smooth([[122.6, 31], [80, 32.4], [40, 31.2], [2.4, 32]])];
	const marks = onAccent(s, () => {
		dab(s, edge, WHITE);
		loop(s, edge, 1.2);
		draw(s, [[111, 25], [116, 25]], 0.7);
		draw(s, [[8, 25], [13, 25]], 0.7);
		shade(s, [[100, 30], [122, 28], [122.6, 31], [100, 32.2]], -0.9, 1.8);
	});
	return finish(s, '0 0 124 34', [edge], marks);
}

write('links2-cookie-left', half('left', 6101));
write('links2-cookie-right', half('right', 6201));
write('links2-cookie-paper', paper());
write('links2-cookie-plate', plate(false));
write('links2-cookie-plate-crumbs', plate(true));
write('links2-cookie-slip', slip());
