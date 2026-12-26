// The study room shared by the Elements "label" study-stream takes: a big window at dusk over the rooftops, its sill, the ginger cat, plants and the desk lamp. Each part draws onto a sheet at a place and scale it is given.
import { YELLOW, arc, dab, dot, draw, loop, shade } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, onAccent } from './computed-chain-kit.ts';

export const SKY = '#9fb3e6';
export const DUSK = '#c4aee3';
export const GINGER = '#f2a65e';
export const SCARF = '#e2705f';
export const SWEATER = '#86b07a';
export const HAIR = '#a97a55';
export const SKIN = '#f3d2b6';
export const CUPS = '#8f7bb0';
export const WOOD = '#c99a6b';
export { GREEN, YELLOW };

/** A smooth closed or open curve through the given points. */
export function smooth(points: P[], closed = false, steps = 6): P[] {
	const n = points.length;
	const at = (i: number): P => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
	const out: P[] = [];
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

/** Moves and scales points drawn about (0, 0). */
export const place = (points: P[], x: number, y: number, k = 1): P[] => points.map(([px, py]) => [x + px * k, y + py * k]);

/** The window: frame, four panes of dusk sky, the rooftops of an old town across the street. Returns the dark-ink marks drawn on the sky. */
export function windowAt(s: Sheet, x0: number, y0: number, x1: number, y1: number): string {
	const glass = box(x0 + 4, y0 + 4, x1 - 4, y1 - 3);
	const mid = (x0 + x1) / 2;
	const bar = y0 + (y1 - y0) * 0.42;
	const lower = box(x0 + 4, y0 + (y1 - y0) * 0.5, x1 - 4, y1 - 3);
	dab(s, glass, SKY);
	dab(s, lower, DUSK);
	const w = x1 - x0;
	const h = y1 - y0;
	const roofY = y0 + h * 0.64;
	// The old town's roofline, from left to right: a block, a church tower, chimneys, a long slope.
	const line: P[] = [
		[x0 + 4, roofY + 4],
		[x0 + w * 0.08, roofY + 4],
		[x0 + w * 0.1, roofY - 4],
		[x0 + w * 0.22, roofY - 6],
		[x0 + w * 0.24, roofY + 1],
		[x0 + w * 0.3, roofY + 1],
		[x0 + w * 0.3, roofY - h * 0.22],
		[x0 + w * 0.33, roofY - h * 0.3],
		[x0 + w * 0.36, roofY - h * 0.22],
		[x0 + w * 0.36, roofY - 2],
		[x0 + w * 0.46, roofY - 9],
		[x0 + w * 0.58, roofY - 2],
		[x0 + w * 0.62, roofY - 2],
		[x0 + w * 0.62, roofY - 10],
		[x0 + w * 0.78, roofY - 12],
		[x0 + w * 0.8, roofY - 4],
		[x0 + w * 0.88, roofY - 4],
		[x0 + w * 0.94, roofY + 2],
		[x1 - 4, roofY + 2],
	];
	const town: P[] = [...line, [x1 - 4, y1 - 3], [x0 + 4, y1 - 3]];
	const lit: P[] = [];
	for (const [fx, fy] of [[0.12, 0.12], [0.18, 0.2], [0.42, 0.14], [0.5, 0.22], [0.54, 0.1], [0.7, 0.12], [0.74, 0.22], [0.86, 0.16], [0.9, 0.26], [0.26, 0.26]] as const) lit.push([x0 + w * fx, roofY + (y1 - roofY) * fy + 3]);
	for (const [x, y] of lit) dab(s, box(x - 1.6, y - 1.8, x + 1.6, y + 1.8), YELLOW);
	const marks = onAccent(s, () => {
		draw(s, line, 1.1);
		shade(s, town, -0.9, 1.7);
		shade(s, town, 0.75, 2.6);
		for (const [x, y] of lit) loop(s, box(x - 1.6, y - 1.8, x + 1.6, y + 1.8), 0.5);
		// Chimney pots on the roofs and the tower's little cross.
		for (const fx of [0.15, 0.2, 0.5, 0.7, 0.74]) {
			const cx = x0 + w * fx;
			const top = fx < 0.25 ? roofY - 5 : fx < 0.6 ? roofY - 7 : roofY - 11;
			loop(s, box(cx - 1.4, top - 5, cx + 1.4, top + 1), 0.7);
		}
		const tx = x0 + w * 0.33;
		const ty = roofY - h * 0.3;
		draw(s, [[tx, ty], [tx, ty - 5]], 0.7);
		draw(s, [[tx - 1.6, ty - 3.6], [tx + 1.6, ty - 3.6]], 0.6);
		// A crescent moon and three stars over the roofs.
		draw(s, [...arc(x1 - w * 0.2, y0 + h * 0.15, 4.5, 4.5, 70, 290, 10), ...arc(x1 - w * 0.2 + 2.2, y0 + h * 0.14, 3.6, 4, 260, 100, 8)], 0.8);
		for (const [fx, fy] of [[0.14, 0.12], [0.5, 0.08], [0.62, 0.24]] as const) {
			const [sx, sy] = [x0 + w * fx, y0 + h * fy];
			draw(s, [[sx - 1.6, sy], [sx + 1.6, sy]], 0.5);
			draw(s, [[sx, sy - 1.6], [sx, sy + 1.6]], 0.5);
		}
		loop(s, glass, 1.1);
	});
	// The frame, the bars that cross it, a curtain gathered on the left.
	loop(s, box(x0, y0, x1, y1), 1.6);
	draw(s, [[mid, y0 + 4], [mid, y1 - 3]], 1.8);
	draw(s, [[mid + 2.2, y0 + 4], [mid + 2.2, y1 - 3]], 0.7);
	draw(s, [[x0 + 4, bar], [x1 - 4, bar]], 1.6);
	return marks;
}

/** The sill board under the window, from x0 to x1, its top at y. */
export function sillAt(s: Sheet, x0: number, x1: number, y: number): P[][] {
	const board = box(x0, y, x1, y + 5);
	loop(s, board, 1.4);
	shade(s, box(x0 + 2, y + 5, x1 - 4, y + 8), -0.9, 1.4);
	return [board];
}

/** The ginger cat asleep in a loaf on the sill, nose tucked into its tail; centred on x with its belly on y, k units per unit. */
export function sleepingCat(s: Sheet, x: number, y: number, k = 1): { paper: P[][]; marks: string } {
	const body = place(smooth([[-22, 0], [-24, -8], [-18, -16], [-4, -19], [10, -16], [20, -9], [22, 0]], true), x, y, k);
	const head = place(smooth([[-27, 0], [-31, -7], [-29, -15], [-22, -19], [-14, -17], [-11, -9], [-14, -1]], true), x, y, k);
	const ears = [place([[-28, -15], [-29, -23], [-23, -18]], x, y, k), place([[-19, -18], [-15, -24], [-13, -15]], x, y, k)];
	dab(s, body, GINGER);
	dab(s, head, GINGER);
	for (const ear of ears) dab(s, ear, GINGER);
	const marks = onAccent(s, () => {
		loop(s, body, 1.4);
		loop(s, head, 1.3);
		for (const ear of ears) loop(s, ear, 1.1);
		// Tabby stripes over the back, the tail wrapped round the front.
		for (const fx of [-8, -2, 4, 10]) draw(s, place([[fx, -18], [fx + 1.5, -13], [fx + 0.5, -9]], x, y, k), 0.8);
		draw(s, place(smooth([[20, -2], [10, 1], [-8, 1], [-18, -2], [-22, -5]]), x, y, k), 1.2);
		draw(s, place(smooth([[19, -5], [8, -3], [-8, -3], [-16, -5]]), x, y, k), 0.7);
		// Closed eyes, a nose, whiskers.
		draw(s, place(arc(-25, -10, 2.2, 1.2, 10, 170, 6), x, y, k), 0.8);
		draw(s, place(arc(-18.5, -10.5, 2.2, 1.2, 10, 170, 6), x, y, k), 0.8);
		dot(s, x - 22 * k, y - 7 * k, 0.6 * k);
		draw(s, place([[-25, -6], [-33, -5]], x, y, k), 0.4);
		draw(s, place([[-25, -5], [-32, -2.5]], x, y, k), 0.4);
		shade(s, place(smooth([[4, -2], [18, -4], [21, -1], [14, 0]], true), x, y, k), -0.9, 1.5);
	});
	return { paper: [body, head, ...ears], marks };
}

/** A potted plant with a few long leaves, standing on y at x. */
export function pottedPlant(s: Sheet, x: number, y: number, k = 1): { paper: P[][]; marks: string } {
	const pot = place([[-7, 0], [-8.5, -11], [8.5, -11], [7, 0]], x, y, k);
	const leaves = [
		smooth([[0, -11], [-6, -20], [-12, -30], [-6, -26], [0, -14]], true),
		smooth([[0, -11], [2, -24], [1, -36], [5, -26], [2, -12]], true),
		smooth([[1, -11], [8, -18], [15, -24], [10, -16], [3, -10]], true),
		smooth([[-1, -11], [-9, -14], [-16, -15], [-9, -11]], true),
	].map((leaf) => place(leaf, x, y, k));
	dab(s, pot, '#e0a07a');
	for (const leaf of leaves) dab(s, leaf, GREEN);
	const marks = onAccent(s, () => {
		loop(s, pot, 1.2);
		draw(s, place([[-8.2, -8.5], [8.2, -8.5]], x, y, k), 0.8);
		shade(s, place([[2, -8], [7.8, -8], [6.6, -0.5], [3, -0.5]], x, y, k), -0.9, 1.4);
		for (const leaf of leaves) loop(s, leaf, 0.9);
	});
	return { paper: [pot, ...leaves], marks };
}

/** A plant hanging from the ceiling on three cords, its pot at (x, y), trailing leaves down. */
export function hangingPlant(s: Sheet, x: number, y: number, k = 1, top = 0): { paper: P[][]; marks: string } {
	for (const dx of [-6, 0, 6]) draw(s, [[x, top], [x + dx * k, y - 4 * k]], 0.6);
	const pot = place(smooth([[-8, -4], [8, -4], [6, 4], [0, 6], [-6, 4]], true), x, y, k);
	const trail = [
		[[-6, 2], [-10, 10], [-9, 20], [-12, 30]],
		[[5, 3], [9, 12], [7, 22]],
		[[0, 5], [1, 14]],
	] as P[][];
	const leaves: P[][] = [];
	for (const vine of trail)
		for (const [i, [lx, ly]] of vine.entries())
			if (i > 0) leaves.push(place(smooth([[lx, ly], [lx - 3, ly + 2], [lx, ly + 5], [lx + 3, ly + 2]], true), x, y, k));
	dab(s, pot, '#e0a07a');
	for (const leaf of leaves) dab(s, leaf, GREEN);
	const marks = onAccent(s, () => {
		loop(s, pot, 1.1);
		for (const vine of trail) draw(s, place(smooth(vine), x, y, k), 0.6);
		for (const leaf of leaves) loop(s, leaf, 0.7);
	});
	return { paper: [pot, ...leaves], marks };
}

/** The desk lamp: a round base at (x, y), one bent arm, a cone shade pointing down and to the right. */
export function lamp(s: Sheet, x: number, y: number, k = 1, lit = true): { paper: P[][]; marks: string } {
	const base = place(ellipse(0, -1.5, 9, 2.6, 16), x, y, k);
	const shadeCone = place([[6, -44], [22, -38], [26, -27], [12, -31]], x, y, k);
	const bulb = place(ellipse(19, -28.5, 3.4, 2.2, 10), x, y, k);
	if (lit) dab(s, bulb, YELLOW);
	dab(s, shadeCone, SCARF);
	loop(s, base, 1.3);
	draw(s, place([[0, -3], [-4, -26], [6, -41]], x, y, k), 1.6);
	draw(s, place([[1.4, -3], [-2.6, -26], [7.4, -40]], x, y, k), 0.6);
	loop(s, place(ellipse(-4, -26, 1.6, 1.6, 8), x, y, k), 0.8);
	const marks = onAccent(s, () => {
		loop(s, shadeCone, 1.3);
		shade(s, place([[8, -42], [14, -40], [16, -30], [12, -31]], x, y, k), -0.9, 1.4);
		if (lit) loop(s, bulb, 0.7);
	});
	return { paper: [shadeCone, base], marks };
}

/** The warm pool of lamplight under the shade, for its own layer. */
export function glowAt(x: number, y: number, k = 1): P[] {
	return place(smooth([[13, -30], [25, -28], [42, -10], [50, -2], [44, 1], [22, 2], [4, 1], [-2, -1], [3, -8]], true), x, y, k);
}

export { box, ellipse, roundRect };
