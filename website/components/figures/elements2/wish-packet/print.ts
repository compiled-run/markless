// The novelty packet's print and the willow stick, shared by the wish figures: hand lettering laid as brush strokes, halftone dots, worn-ink specks, toy-shop motifs and a knobbly stick.
import { seeded } from '../../ink/ink.ts';
import { at, curve, ellipse, hatch, line, offset, outline, S, shape, stroke } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';

type Glyph = { readonly w: number; readonly runs: readonly P[][] };

const ring = (cx: number, cy: number, rx: number, ry: number, from = -Math.PI / 2, turn = 1.06): P[] =>
	Array.from({ length: 23 }, (_, i) => {
		const a = from + (i / 22) * Math.PI * 2 * turn;
		return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
	});

/** Letter skeletons in a box one unit tall: each run is one brush stroke. */
const GLYPHS: Record<string, Glyph> = {
	A: { w: 0.72, runs: [[[0, 1], [0.2, 0.42], [0.36, 0]], [[0.36, 0], [0.52, 0.42], [0.72, 1]], [[0.15, 0.64], [0.58, 0.64]]] },
	D: { w: 0.62, runs: [[[0.02, 0], [0, 1]], [[0, 0.02], [0.3, 0], [0.54, 0.14], [0.63, 0.5], [0.55, 0.86], [0.3, 1], [0, 0.99]]] },
	E: { w: 0.54, runs: [[[0.56, 0.02], [0, 0], [0.02, 1], [0.56, 0.98]], [[0, 0.5], [0.44, 0.49]]] },
	G: { w: 0.66, runs: [[[0.62, 0.17], [0.46, 0.02], [0.3, 0], [0.1, 0.12], [0, 0.5], [0.1, 0.88], [0.32, 1], [0.52, 0.96], [0.64, 0.8], [0.64, 0.56], [0.38, 0.56]]] },
	H: { w: 0.62, runs: [[[0, 0], [0.01, 1]], [[0.62, 0], [0.61, 1]], [[0, 0.5], [0.62, 0.48]]] },
	I: { w: 0.04, runs: [[[0.02, 0], [0, 1]]] },
	L: { w: 0.5, runs: [[[0, 0], [0.01, 1], [0.52, 0.98]]] },
	N: { w: 0.64, runs: [[[0, 1], [0.01, 0], [0.63, 1], [0.64, 0]]] },
	O: { w: 0.72, runs: [ring(0.36, 0.5, 0.36, 0.5)] },
	P: { w: 0.58, runs: [[[0.01, 1], [0, 0], [0.34, 0], [0.54, 0.1], [0.59, 0.27], [0.5, 0.45], [0.3, 0.52], [0, 0.52]]] },
	S: { w: 0.58, runs: [[[0.56, 0.13], [0.4, 0.01], [0.2, 0], [0.04, 0.12], [0.06, 0.33], [0.3, 0.48], [0.52, 0.62], [0.58, 0.82], [0.45, 0.98], [0.22, 1], [0, 0.87]]] },
	T: { w: 0.62, runs: [[[0, 0.01], [0.62, 0]], [[0.31, 0], [0.3, 1]]] },
	U: { w: 0.62, runs: [[[0, 0], [0, 0.68], [0.1, 0.92], [0.31, 1], [0.52, 0.92], [0.62, 0.68], [0.62, 0]]] },
	W: { w: 0.86, runs: [[[0, 0], [0.2, 1], [0.43, 0.3], [0.66, 1], [0.86, 0]]] },
	Y: { w: 0.64, runs: [[[0, 0], [0.32, 0.52], [0.64, 0]], [[0.32, 0.52], [0.31, 1]]] },
	'!': { w: 0.06, runs: [[[0.04, 0], [0.02, 0.66]], [[0.02, 0.92], [0.03, 1]]] },
	'1': { w: 0.32, runs: [[[0.04, 0.2], [0.26, 0], [0.26, 1]]] },
	'2': { w: 0.56, runs: [[[0.02, 0.2], [0.15, 0.03], [0.35, 0], [0.52, 0.12], [0.52, 0.32], [0.3, 0.6], [0, 1], [0.58, 0.98]]] },
	'3': { w: 0.57, runs: [[[0.02, 0.12], [0.2, 0], [0.42, 0.02], [0.54, 0.16], [0.5, 0.36], [0.27, 0.47], [0.5, 0.56], [0.58, 0.77], [0.45, 0.96], [0.22, 1], [0, 0.88]]] },
};

export type Lettering = {
	readonly x: number;
	readonly y: number;
	readonly size: number;
	readonly seed: number;
	/** Baseline sag at the ends, in units of size: positive bends the line into a smile. */
	readonly arc?: number;
	readonly track?: number;
	readonly weight?: number;
	readonly slant?: number;
	/** Turns the whole line about its anchor, in radians. */
	readonly turn?: number;
};

/** A word in hand-drawn carnival capitals, centred on x with its baseline at y: the letter body and its offset black shadow, both as ink shapes. */
export function letters(text: string, o: Lettering) {
	const { x, y, size, seed, arc = 0, track = 0.2, weight = 0.2, slant = 0.08, turn = 0 } = o;
	const ct = Math.cos(turn);
	const st = Math.sin(turn);
	const rnd = seeded(seed);
	const widths = [...text].map((ch) => (ch === ' ' ? 0.34 : (GLYPHS[ch]?.w ?? 0.5)) + track);
	const total = widths.reduce((a, b) => a + b, 0) - track;
	let cursor = -total / 2;
	let body = '';
	let shadow = '';
	[...text].forEach((ch, i) => {
		const glyph = GLYPHS[ch];
		const w = widths[i] ?? 0;
		if (!glyph) {
			cursor += w;
			return;
		}
		const mid = cursor + glyph.w / 2;
		const u = (mid / (total / 2 || 1)) * 1;
		const bob = (rnd() - 0.5) * 0.08 + arc * u * u;
		const tilt = (rnd() - 0.5) * 0.07 + Math.atan(arc * 2 * u / (total / 2 || 1));
		const grow = 0.96 + rnd() * 0.1;
		const place = ([gx, gy]: P): P => {
			const lx = (gx - glyph.w / 2) * grow + slant * (1 - gy);
			const ly = (gy - 1) * grow;
			const c = Math.cos(tilt);
			const s = Math.sin(tilt);
			const dx = (mid + lx * c - ly * s) * size;
			const dy = (bob + lx * s + ly * c) * size;
			return [x + dx * ct - dy * st, y + dx * st + dy * ct];
		};
		glyph.runs.forEach((run, k) => {
			const pts = curve(run.map(place), run.length > 4 ? 3 : 6);
			const nib = size * weight * (0.92 + rnd() * 0.16);
			body += stroke(pts, { w: nib, seed: seed + i * 17 + k, wobble: size * 0.012, over: size * 0.015 });
			shadow += stroke(pts.map(([px, py]): P => [px + size * 0.07, py + size * 0.06]), { w: nib * 1.12, seed: seed + i * 17 + k + 500, wobble: size * 0.012, over: size * 0.02 });
		});
		cursor += w;
	});
	return { body, shadow };
}

/** A four-point sparkle star, the packet's own. */
export const sparkle = (cx: number, cy: number, r: number, turn = 0): P[] =>
	Array.from({ length: 16 }, (_, i) => {
		const a = turn - Math.PI / 2 + (i * Math.PI) / 8;
		const k = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.2 : r * 0.3;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
	});

export const star5 = (cx: number, cy: number, r: number, turn = 0): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
		const k = i % 2 === 0 ? r : r * 0.44;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
	});

export const heart = (cx: number, cy: number, s: number): P[] => [
	...curve([[cx, cy + s], [cx - s * 1.05, cy], [cx - s * 0.8, cy - s * 0.75], [cx - s * 0.2, cy - s * 0.7], [cx, cy - s * 0.3]], 4),
	...curve([[cx, cy - s * 0.3], [cx + s * 0.2, cy - s * 0.7], [cx + s * 0.8, cy - s * 0.75], [cx + s * 1.05, cy], [cx, cy + s]], 4).slice(1),
];

export const spiral = (cx: number, cy: number, r: number): P[] => Array.from({ length: 30 }, (_, i) => [cx + Math.cos(i * 0.62) * r * (i / 30), cy + Math.sin(i * 0.62) * r * (i / 30)]);

/** An asterisk of quick flicks. */
export const asterisk = (cx: number, cy: number, r: number, seed: number) =>
	[0, 1, 2].map((k) => {
		const a = (k * Math.PI) / 3 + 0.3;
		return stroke([[cx - Math.cos(a) * r, cy - Math.sin(a) * r], [cx + Math.cos(a) * r, cy + Math.sin(a) * r]], { w: r * 0.32, seed: seed + k, over: 0.3 });
	}).join('');

/** Dots as zero-length round-capped moves, so a thousand of them stay small: draw with a stroke width and round caps. */
const dots = (pts: P[]) => pts.map(([x, y]) => `M${at(x)} ${at(y)}h0`).join('');

/** Halftone dots on a rotated grid inside a polygon, sized by `tone` (0 to 1) at each point, with dropouts where the plate missed. */
export function halftone(poly: P[], gap: number, tone: (p: P) => number, seed: number) {
	const rnd = seeded(seed);
	const xs = poly.map((p) => p[0]);
	const ys = poly.map((p) => p[1]);
	const inside = ([px, py]: P) => {
		let hit = false;
		for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
			const [xi, yi] = poly[i] as P;
			const [xj, yj] = poly[j] as P;
			if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
		}
		return hit;
	};
	const tiers: P[][] = [[], [], []];
	const c = Math.cos(0.26);
	const s = Math.sin(0.26);
	const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
	const span = Math.hypot(x1 - x0, y1 - y0);
	const cx = (x0 + x1) / 2;
	const cy = (y0 + y1) / 2;
	for (let u = -span / 2; u < span / 2; u += gap)
		for (let v = -span / 2; v < span / 2; v += gap) {
			const p: P = [cx + u * c - v * s + (rnd() - 0.5) * gap * 0.25, cy + u * s + v * c + (rnd() - 0.5) * gap * 0.25];
			if (!inside(p) || rnd() < 0.14) continue;
			const t = tone(p) + (rnd() - 0.5) * 0.25;
			if (t < 0.15) continue;
			tiers[t < 0.45 ? 0 : t < 0.75 ? 1 : 2]?.push(p);
		}
	return { small: dots(tiers[0] ?? []), mid: dots(tiers[1] ?? []), big: dots(tiers[2] ?? []) };
}

/** Worn ink: pale specks and short scuffs scattered over an area, laid in the paper colour above the print. */
export function wear(x0: number, y0: number, x1: number, y1: number, count: number, seed: number, near?: (p: P) => number) {
	const rnd = seeded(seed);
	const specks: P[] = [];
	let scuffs = '';
	for (let i = 0; i < count; i++) {
		const p: P = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
		if (near && rnd() > near(p)) continue;
		if (rnd() < 0.06) {
			const a = rnd() * Math.PI;
			const l = 3 + rnd() * 9;
			scuffs += stroke([p, [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l]], { w: 0.9 + rnd() * 1.2, seed: seed + i, over: 0.2, wobble: 0.3 });
		} else specks.push(p);
	}
	return { specks: dots(specks), scuffs };
}

/** Short paper fibres for the grain of card stock. */
export function fibres(x0: number, y0: number, x1: number, y1: number, count: number, seed: number) {
	const rnd = seeded(seed);
	let d = '';
	for (let i = 0; i < count; i++) {
		const x = x0 + rnd() * (x1 - x0);
		const y = y0 + rnd() * (y1 - y0);
		const a = (rnd() - 0.5) * 1.2;
		const l = 2 + rnd() * 6;
		d += `M${at(x)} ${at(y)}l${at(Math.cos(a) * l)} ${at(Math.sin(a) * l)}`;
	}
	return d;
}

/** A tube round a run whose radius changes along it. */
export function tube(run: P[], radius: (t: number) => number): P[] {
	const n = run.length - 1 || 1;
	const side = (sign: number) =>
		run.map((p, i) => {
			const a = run[Math.max(0, i - 1)] as P;
			const b = run[Math.min(run.length - 1, i + 1)] as P;
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const r = radius(i / n) * sign;
			return [p[0] - ((b[1] - a[1]) / l) * r, p[1] + ((b[0] - a[0]) / l) * r] as P;
		});
	return [...side(1), ...side(-1).reverse()];
}

export type Stick = { readonly run: P[]; readonly radius: (t: number) => number; readonly seed: number; readonly knots: readonly number[]; readonly light: P };

/** A willow stick: bark fill, grain lines along it, knots, bark flecks, hatching on its shadow side and its ink. */
export function willow(stick: Stick) {
	const { run, radius, seed, knots, light } = stick;
	const body = tube(run, radius);
	const n = run.length - 1;
	const rnd = seeded(seed);
	let grain = '';
	for (let k = 0; k < 5; k++) {
		const f = -0.7 + (k / 4) * 1.4;
		const from = Math.floor(rnd() * n * 0.25);
		const to = n - Math.floor(rnd() * n * 0.2);
		const pts: P[] = [];
		for (let i = from; i <= to; i++) {
			const p = run[i] as P;
			const a = run[Math.max(0, i - 1)] as P;
			const b = run[Math.min(n, i + 1)] as P;
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const r = radius(i / n) * (f + Math.sin(i * 0.9 + k) * 0.06);
			pts.push([p[0] - ((b[1] - a[1]) / l) * r, p[1] + ((b[0] - a[0]) / l) * r]);
		}
		// Each grain line is broken into a few dashes, as a pen drags along bark.
		for (let c = 0; c < pts.length; ) {
			const len = 4 + Math.floor(rnd() * 9);
			grain += stroke(pts.slice(c, c + len), { w: 0.5 + rnd() * 0.5, seed: seed + 40 + k * 13 + c, over: 0.3, wobble: 0.4 });
			c += len + 1 + Math.floor(rnd() * 4);
		}
	}
	const knotInk = knots
		.map((t, k) => {
			const i = Math.round(t * n);
			const p = run[i] as P;
			const r = radius(t);
			const e = ellipse(p[0], p[1] + r * 0.15, r * 0.55, r * 0.32, 14);
			return outline(e, { w: 1.1, seed: seed + 70 + k }) + outline(ellipse(p[0], p[1] + r * 0.15, r * 0.2, r * 0.12, 8), { w: 1.6, seed: seed + 75 + k }) + line(ellipse(p[0] + 1, p[1] + r * 0.15, r * 0.78, r * 0.5, 16).slice(2, 12), { w: 0.6, seed: seed + 78 + k, over: 0.2 });
		})
		.join('');
	let flecks = '';
	for (let k = 0; k < 26; k++) {
		const i = Math.floor(rnd() * n);
		const p = run[i] as P;
		const r = radius(i / n) * (rnd() * 1.4 - 0.7);
		const q: P = [p[0] + (rnd() - 0.5) * 4, p[1] + r];
		flecks += stroke([q, [q[0] + 2 + rnd() * 3, q[1] + (rnd() - 0.5) * 2]], { w: 1 + rnd() * 0.8, seed: seed + 90 + k, over: 0.1, wobble: 0.2 });
	}
	const under = offset(run, 0).map(([x, y], i): P => [x, y + radius(i / n) * 0.1]);
	const shadeSide: P[] = [...under, ...tube(run, radius).slice(run.length).reverse()];
	return {
		fill: shape(body),
		grain,
		knots: knotInk,
		flecks,
		tone: hatch(shadeSide, 2.2, 2.4, seed + 3, { cluster: 3, skip: 0.15, trim: 0.25 }) + hatch(shadeSide, 0.5, 3.4, seed + 4, { cluster: 3, skip: 0.45, trim: 0.4 }),
		ink: outline(body, { w: 1.7, heavy: 1.4, seed: seed + 1, centre: light }),
	};
}

/** A snapped end: the bark torn in a jag with pale wood fibres standing out of it. */
export function splinters(tip: P, dir: number, r: number, seed: number) {
	const rnd = seeded(seed);
	const jag: P[] = Array.from({ length: 7 }, (_, k) => {
		const v = -r + (2 * r * k) / 6;
		const out = (k % 2 ? 7 : 1) + rnd() * 6;
		return [tip[0] + dir * out, tip[1] + v];
	});
	let fibre = '';
	for (let k = 0; k < 5; k++) {
		const v = -r * 0.7 + rnd() * r * 1.4;
		const l = 6 + rnd() * 10;
		fibre += stroke([[tip[0] - dir * 3, tip[1] + v], [tip[0] + dir * l, tip[1] + v + (rnd() - 0.5) * 5]], { w: 0.7, seed: seed + 10 + k, over: 0.2 });
	}
	return { jag, fibre };
}

export { S };
