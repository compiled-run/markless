// The wish packet's print and the willow stick, shared by the hands and counter figures: brush lettering, misregistered red, halftone, worn specks, toy-shop motifs, bark.
import { noise1, normalAt, resample, seeded } from '../../ink/ink.ts';
import { curve, ellipse, hatch, line, offset, outline, shape, stroke } from './pen.ts';
import type { P } from './pen.ts';

export type { P };

export const move = (pts: P[], f: (p: P) => P): P[] => pts.map(f);

/** A placement: rotate by `turn` radians about the origin, squash y by `squash`, then shift to (x, y). */
export function place(x: number, y: number, turn = 0, squash = 1) {
	const c = Math.cos(turn);
	const s = Math.sin(turn);
	return ([u, v]: P): P => [x + u * c - v * squash * s, y + u * s + v * squash * c];
}

export function inside([x, y]: P, poly: P[]): boolean {
	let hit = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [xi, yi] = poly[i]!;
		const [xj, yj] = poly[j]!;
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
	}
	return hit;
}

function bounds(poly: P[]) {
	const xs = poly.map((p) => p[0]);
	const ys = poly.map((p) => p[1]);
	return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** A chunky brush run with round ends and a slightly uneven width, as a closed polygon. */
export function fat(points: P[], w: number, seed: number, step = 3): P[] {
	const rnd = seeded(seed);
	const swell = noise1(rnd, 4);
	const run = resample(points, step);
	const n = run.length;
	if (n < 2) return [];
	const left: P[] = [];
	const right: P[] = [];
	const half = (i: number) => (w / 2) * (1 + swell(i / n) * 0.14);
	for (let i = 0; i < n; i++) {
		const [nx, ny] = normalAt(run, i);
		const [x, y] = run[i]!;
		left.push([x + nx * half(i), y + ny * half(i)]);
		right.push([x - nx * half(i), y - ny * half(i)]);
	}
	const cap = (p: P, q: P, h: number, from: number): P[] => {
		const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
		const d: P = [(p[0] - q[0]) / l, (p[1] - q[1]) / l];
		const nn: P = [-d[1] * from, d[0] * from];
		return [1, 2, 3, 4].map((k) => {
			const t = (k / 5) * Math.PI;
			return [p[0] + nn[0] * Math.cos(t) * h + d[0] * Math.sin(t) * h, p[1] + nn[1] * Math.cos(t) * h + d[1] * Math.sin(t) * h];
		});
	};
	return [...left, ...cap(run[n - 1]!, run[n - 2]!, half(n - 1), 1), ...right.reverse(), ...cap(run[0]!, run[1]!, half(0), 1)];
}

type Run = { readonly pts: P[]; readonly smooth?: true };
type Glyph = { readonly w: number; readonly runs: readonly Run[] };

const poly = (...pts: P[]): Run => ({ pts });
const smooth = (...pts: P[]): Run => ({ pts, smooth: true });

/** Capitals on a 14-high grid, one pen path per stroke. */
const GLYPHS: Record<string, Glyph> = {
	A: { w: 10, runs: [poly([0.5, 14], [5, 0], [9.5, 14]), poly([2.4, 9], [7.6, 9])] },
	C: { w: 9.5, runs: [smooth([9, 2.4], [6, 0.2], [2.4, 1.2], [0.6, 5.5], [1, 10.4], [3.4, 13.6], [6.4, 13.9], [9, 11.6])] },
	D: { w: 10, runs: [poly([1, 0], [1, 14]), smooth([1, 0], [5, 0.4], [8.6, 3], [9.4, 7], [8.6, 11], [5, 13.6], [1, 14])] },
	E: { w: 9, runs: [poly([8.6, 0], [1, 0], [1, 14], [8.6, 14]), poly([1, 7], [7, 7])] },
	F: { w: 9, runs: [poly([8.6, 0], [1, 0], [1, 14]), poly([1, 7], [7, 7])] },
	G: { w: 10, runs: [smooth([9, 2.6], [6, 0.2], [2.4, 1.2], [0.6, 5.5], [1, 10.4], [3.4, 13.6], [6.4, 13.9], [9.2, 11.6], [9.2, 8]), poly([9.2, 8], [5.6, 8])] },
	H: { w: 10, runs: [poly([1, 0], [1, 14]), poly([9, 0], [9, 14]), poly([1, 7], [9, 7])] },
	I: { w: 3.4, runs: [poly([1.7, 0], [1.7, 14])] },
	L: { w: 8.6, runs: [poly([1, 0], [1, 14], [8.4, 14])] },
	M: { w: 12, runs: [poly([1, 14], [1.4, 0], [6, 9.4], [10.6, 0], [11, 14])] },
	N: { w: 10, runs: [poly([1, 14], [1, 0], [9, 14], [9, 0])] },
	O: { w: 10.6, runs: [smooth([5.3, 0], [9.4, 2.6], [10.2, 7], [9.4, 11.4], [5.3, 14], [1.2, 11.4], [0.4, 7], [1.2, 2.6], [5.3, 0])] },
	R: { w: 10, runs: [poly([1, 14], [1, 0], [5.4, 0]), smooth([5.4, 0], [8.4, 1.2], [9.2, 3.8], [8.2, 6.2], [5, 7], [1, 7]), poly([5, 7], [9.4, 14])] },
	S: { w: 9.4, runs: [smooth([8.8, 2.2], [6, 0.1], [2.6, 0.5], [0.9, 3.4], [2.6, 6.2], [6.8, 7.6], [9, 10.4], [7.8, 13.3], [4.2, 14], [0.6, 12])] },
	T: { w: 10, runs: [poly([0.2, 0], [9.8, 0]), poly([5, 0], [5, 14])] },
	U: { w: 10, runs: [smooth([1, 0], [1, 9.6], [2.6, 13.2], [5, 14], [7.4, 13.2], [9, 9.6], [9, 0])] },
	W: { w: 13, runs: [poly([0.3, 0], [3.2, 14], [6.5, 4.6], [9.8, 14], [12.7, 0])] },
	Y: { w: 10, runs: [poly([0.4, 0], [5, 7.2], [9.6, 0]), poly([5, 7.2], [5, 14])] },
	Z: { w: 9.4, runs: [poly([0.8, 0], [8.8, 0], [0.8, 14], [8.8, 14])] },
	'!': { w: 3.4, runs: [poly([1.7, 0], [1.7, 9.4]), poly([1.7, 13.2], [1.7, 13.8])] },
	'2': { w: 9.4, runs: [smooth([0.8, 3], [3, 0.3], [6.6, 0.3], [8.8, 3], [8, 6.6], [0.9, 14]), poly([0.9, 14], [9, 14])] },
	'5': { w: 9.4, runs: [poly([8.6, 0], [2, 0], [1.4, 6]), smooth([1.4, 6], [5, 5.1], [8.6, 7], [9, 10.6], [7, 13.5], [4, 14], [0.8, 12.4])] },
	'¢': { w: 9, runs: [smooth([8, 5.6], [5.6, 4], [2.4, 5.1], [1, 9], [2.4, 12.9], [5.6, 14], [8, 12.6]), poly([5, 1.8], [5, 16.4])] },
	' ': { w: 5, runs: [] },
};

type Lay = {
	/** Left end of the baseline's top, in design units. */
	readonly x: number;
	readonly y: number;
	/** Cap height. */
	readonly h: number;
	readonly seed: number;
	/** Letter spacing as a share of the height. */
	readonly gap?: number;
	/** Each letter drops by this times its squared distance from the middle, for an arch. */
	readonly arch?: number;
	/** Each letter leans by this many radians per step from the middle, following the arch. */
	readonly lean?: number;
	/** Random tilt and bounce, as hand lettering has. */
	readonly jitter?: number;
	/** A last placement applied to every point, for print on a turned or foreshortened surface. */
	readonly to?: (p: P) => P;
};

/** Each letter's pen paths placed on the surface, in design units. */
function laid(text: string, lay: Lay): { runs: Run[]; key: string }[] {
	const k = lay.h / 14;
	const gap = (lay.gap ?? 0.16) * lay.h;
	const rnd = seeded(lay.seed);
	const widths = [...text].map((ch) => (GLYPHS[ch]?.w ?? 8) * k);
	const total = widths.reduce((s, w) => s + w, 0) + gap * (text.length - 1);
	const mid = (text.length - 1) / 2;
	let x = lay.x;
	const to = lay.to ?? ((p: P) => p);
	return [...text].map((ch, i) => {
		const g = GLYPHS[ch] ?? GLYPHS[' ']!;
		const u = i - mid;
		const jit = lay.jitter ?? 1;
		const tilt = (lay.lean ?? 0) * u + (rnd() - 0.5) * 0.09 * jit;
		const size = 1 + (rnd() - 0.5) * 0.08 * jit;
		const drop = (lay.arch ?? 0) * u * u + (rnd() - 0.5) * lay.h * 0.06 * jit;
		const cx = x + widths[i]! / 2;
		const cy = lay.y + lay.h / 2 + drop;
		const c = Math.cos(tilt);
		const s = Math.sin(tilt);
		const runs = g.runs.map((r) => {
			const base = r.smooth ? curve(r.pts, 6) : r.pts;
			return {
				pts: base.map(([gx, gy]): P => {
					const px = (gx * k - widths[i]! / 2) * size;
					const py = (gy * k - lay.h / 2) * size;
					return to([cx + px * c - py * s, cy + px * s + py * c]);
				}),
				smooth: r.smooth,
			};
		});
		x += widths[i]! + gap;
		void total;
		return { runs, key: `${ch}${i}` };
	});
}

/** Bold brush lettering: the letter shapes as one fill path. Draw it twice, the copy shifted, for the printed drop shadow. */
export function brush(text: string, lay: Lay & { readonly weight?: number }): string {
	const w = lay.h * (lay.weight ?? 0.25);
	let seed = lay.seed * 17;
	return laid(text, lay)
		.flatMap((letter) =>
			letter.runs.flatMap((r) => {
				if (r.smooth) return [shape(fat(r.pts, w, seed++))];
				return r.pts.slice(1).map((p, i) => shape(fat([r.pts[i]!, p], w, seed++)));
			}),
		)
		.join('');
}

/** Thin hand lettering in pen, for small print and a price written in biro. */
export function scrawl(text: string, lay: Lay & { readonly pen?: number }): string {
	let seed = lay.seed * 13;
	return laid(text, lay)
		.flatMap((letter) => letter.runs.map((r) => line(r.pts, { w: lay.pen ?? lay.h * 0.12, seed: seed++, over: 0.3, wobble: 0.3 })))
		.join('');
}

/** Small irregular specks inside a shape where the ink skipped or wore off and the card shows through. */
export function specks(region: P[], seed: number, count: number, size: number): string {
	const rnd = seeded(seed);
	const b = bounds(region);
	const out: string[] = [];
	for (let tries = 0; out.length < count && tries < count * 20; tries++) {
		const c: P = [b.x0 + rnd() * (b.x1 - b.x0), b.y0 + rnd() * (b.y1 - b.y0)];
		if (!inside(c, region)) continue;
		const r = size * (0.3 + rnd() * rnd() * 1.4);
		const long = 1 + rnd() * 1.6;
		const a = rnd() * Math.PI;
		const n = 5;
		const pts = Array.from({ length: n }, (_, i): P => {
			const t = (i / n) * Math.PI * 2;
			const k = 0.6 + rnd() * 0.5;
			const ex = Math.cos(t) * r * long * k;
			const ey = Math.sin(t) * r * k;
			return [c[0] + ex * Math.cos(a) - ey * Math.sin(a), c[1] + ex * Math.sin(a) + ey * Math.cos(a)];
		});
		out.push(shape(pts));
	}
	return out.join('');
}

/** Printed halftone: dots on a slanted grid that shrink toward `fade`, a few missing. */
export function halftone(region: P[], seed: number, pitch: number, dot: number, fade: P, reach: number): string {
	const rnd = seeded(seed);
	const b = bounds(region);
	const out: string[] = [];
	for (let row = 0, y = b.y0; y <= b.y1; row++, y += pitch * 0.87) {
		for (let x = b.x0 + (row % 2 ? pitch / 2 : 0); x <= b.x1; x += pitch) {
			const p: P = [x + (rnd() - 0.5) * 0.8, y + (rnd() - 0.5) * 0.8];
			if (!inside(p, region) || rnd() < 0.12) continue;
			const k = 1 - Math.min(1, Math.hypot(p[0] - fade[0], p[1] - fade[1]) / reach);
			const r = dot * (0.25 + 0.75 * k) * (0.8 + rnd() * 0.4);
			if (r < 0.7) continue;
			out.push(shape(ellipse(p[0], p[1], r, r * (0.85 + rnd() * 0.3), 6)));
		}
	}
	return out.join('');
}

export const star5 = (cx: number, cy: number, r: number, turn = 0): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + turn + (i * Math.PI) / 5;
		const k = i % 2 === 0 ? r : r * 0.44;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
	});

/** A four-point twinkle with pinched sides. */
export const sparkle = (cx: number, cy: number, r: number): P[] =>
	Array.from({ length: 16 }, (_, i) => {
		const a = (i * Math.PI) / 8;
		const k = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.16 : r * 0.24;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
	});

/** A heart, point down. */
export const heart = (cx: number, cy: number, r: number): P[] => [
	...curve([[cx, cy + r], [cx - r * 1.1, cy - r * 0.1], [cx - r * 0.7, cy - r * 0.85], [cx, cy - r * 0.35]], 4),
	...curve([[cx, cy - r * 0.35], [cx + r * 0.7, cy - r * 0.85], [cx + r * 1.1, cy - r * 0.1], [cx, cy + r]], 4).slice(1),
];

/** The printed all-seeing eye: almond, iris, lashes as rays. */
export function eye(cx: number, cy: number, r: number, seed: number, to: (p: P) => P = (p) => p) {
	const almond: P[] = [...curve([[cx - r, cy], [cx, cy - r * 0.62], [cx + r, cy]], 6), ...curve([[cx + r, cy], [cx, cy + r * 0.62], [cx - r, cy]], 6).slice(1)];
	const iris = ellipse(cx, cy, r * 0.34, r * 0.34, 12);
	const rays = [-2, -1, 0, 1, 2].map((k) => stroke(move([[cx + k * r * 0.4, cy - r * 0.66], [cx + k * r * 0.52, cy - r * 1.02]], to), { w: r * 0.09, seed: seed + 10 + k, over: 0.2 })).join('');
	return {
		white: shape(move(almond, to)),
		ink: outline(move(almond, to), { w: r * 0.1, seed }) + rays,
		iris: shape(move(iris, to)),
		irisInk: outline(move(ellipse(cx, cy, r * 0.14, r * 0.14, 8), to), { w: r * 0.14, seed: seed + 3 }),
	};
}

/** A retro printed face: round head, a boy's quiff or a girl's curls and bow, a wide grin. */
export function face(cx: number, cy: number, r: number, girl: boolean, seed: number, to: (p: P) => P = (p) => p) {
	const m = (pts: P[]) => move(pts, to);
	const head = ellipse(cx, cy, r, r * 1.06, 18);
	const pen = r * 0.1;
	const hair = girl
		? [0, 1, 2, 3, 4].map((i) => {
				const a = Math.PI * (1.05 + i * 0.22);
				const hx = cx + Math.cos(a) * r * 0.98;
				const hy = cy + Math.sin(a) * r * 0.98;
				return outline(m(ellipse(hx, hy, r * 0.32, r * 0.3, 9)), { w: pen, seed: seed + 20 + i });
			}).join('') + outline(m(heart(cx + r * 0.9, cy - r * 0.9, r * 0.32)), { w: pen, seed: seed + 26 })
		: line(m(curve([[cx - r * 0.7, cy - r * 0.7], [cx - r * 0.1, cy - r * 1.25], [cx + r * 0.6, cy - r * 1.05], [cx + r * 0.25, cy - r * 0.7]], 5)), { w: pen * 1.2, seed: seed + 20 });
	return {
		skin: shape(m(head)),
		ink:
			outline(m(head), { w: pen * 1.2, seed }) +
			hair +
			line(m(curve([[cx - r * 0.42, cy - r * 0.12], [cx - r * 0.3, cy - r * 0.26], [cx - r * 0.16, cy - r * 0.12]], 3)), { w: pen, seed: seed + 2, over: 0.2 }) +
			line(m(curve([[cx + r * 0.16, cy - r * 0.12], [cx + r * 0.3, cy - r * 0.26], [cx + r * 0.42, cy - r * 0.12]], 3)), { w: pen, seed: seed + 3, over: 0.2 }) +
			outline(m([...curve([[cx - r * 0.5, cy + r * 0.2], [cx, cy + r * 0.34], [cx + r * 0.5, cy + r * 0.2]], 4), ...curve([[cx + r * 0.5, cy + r * 0.2], [cx, cy + r * 0.78], [cx - r * 0.5, cy + r * 0.2]], 4).slice(1)]), { w: pen, seed: seed + 4 }),
		cheeks: shape(m(ellipse(cx - r * 0.6, cy + r * 0.2, r * 0.17, r * 0.12, 8))) + shape(m(ellipse(cx + r * 0.6, cy + r * 0.2, r * 0.17, r * 0.12, 8))),
	};
}

/** A tube round a run with a radius that changes along it, as one closed polygon. */
export function tube(run: P[], radius: (t: number) => number): P[] {
	const n = run.length;
	const side = (sign: number) =>
		run.map(([x, y], i): P => {
			const [nx, ny] = normalAt(run, i);
			const r = radius(i / (n - 1)) * sign;
			return [x + nx * r, y + ny * r];
		});
	return [...side(1), ...side(-1).reverse()];
}

/** A willow stick: knobbly bark with bud nodes, dark and pale lenticel flecks, grain lines, knots, cut ends showing their rings, shading underneath and a sheen along the top. */
export function willow(path: P[], r: number, seed: number, nodes: number[], ends: readonly [boolean, boolean] = [true, true]) {
	const run = resample(path, 4);
	const rnd = seeded(seed);
	const lump = noise1(rnd, 6);
	const radius = (t: number) => r * (1 + lump(t) * 0.16 + nodes.reduce((s, at) => s + 0.3 * Math.exp(-(((t - at) * 30) ** 2)), 0));
	const body = tube(run, radius);
	const n = run.length;
	const lower = [...offset(run, r * 0.15), ...offset(run, r * 1.35).reverse()];
	const grain = [-0.62, -0.3, 0.05, 0.38, 0.66].map((k, i) => {
		const g = offset(run, r * k + (rnd() - 0.5) * 2);
		const a = Math.floor(rnd() * n * 0.25);
		const b = n - Math.floor(rnd() * n * 0.25);
		return line(g.slice(a, b), { w: 0.7 + rnd() * 0.35, seed: seed + 40 + i, over: 0.4, wobble: 1.3 });
	});
	const dark: string[] = [];
	const pale: string[] = [];
	for (let i = 0; i < Math.round(lengthOf(run) / 6); i++) {
		const idx = 1 + Math.floor(rnd() * (n - 3));
		const [nx, ny] = normalAt(run, idx);
		const [x, y] = run[idx]!;
		const d = (rnd() - 0.5) * 1.6 * r;
		const dx = run[idx + 1]![0] - x;
		const dy = run[idx + 1]![1] - y;
		const l = Math.hypot(dx, dy) || 1;
		const len = 1.4 + rnd() * 2.6;
		const c: P = [x + nx * d, y + ny * d];
		const mark = stroke([[c[0] - (dx / l) * len, c[1] - (dy / l) * len], [c[0] + (dx / l) * len, c[1] + (dy / l) * len]], { w: 1.3 + rnd() * 1.1, seed: seed + 100 + i, over: 0 });
		(i % 3 === 0 ? pale : dark).push(mark);
	}
	const knots = nodes.map((t, i) => {
		const idx = Math.min(n - 2, Math.round(t * (n - 1)));
		const [nx, ny] = normalAt(run, idx);
		const [x, y] = run[idx]!;
		const side = i % 2 ? 0.3 : -0.35;
		const c: P = [x + nx * r * side, y + ny * r * side];
		const tilt = Math.atan2(run[idx + 1]![1] - y, run[idx + 1]![0] - x);
		const ring = (k: number): P[] => ellipse(0, 0, r * 0.62 * k, r * 0.36 * k, 12).map(([u, v]) => [c[0] + u * Math.cos(tilt) - v * Math.sin(tilt), c[1] + u * Math.sin(tilt) + v * Math.cos(tilt)]);
		return { core: ring(0.5), ink: outline(ring(1), { w: 1, seed: seed + 60 + i }) + outline(ring(0.5), { w: 0.8, seed: seed + 70 + i }) };
	});
	const faces = ([0, 1] as const).filter((k) => ends[k]).map((k) => {
		const idx = k === 0 ? 0 : n - 1;
		const [x, y] = run[idx]!;
		const nb = run[k === 0 ? 1 : n - 2]!;
		const tilt = Math.atan2(y - nb[1], x - nb[0]);
		const rr = radius(k);
		const disc = (q: number): P[] => ellipse(0, 0, rr * 0.34 * q, rr * 0.97 * q, 14).map(([u, v]) => [x + u * Math.cos(tilt) - v * Math.sin(tilt), y + u * Math.sin(tilt) + v * Math.cos(tilt)]);
		return { disc: disc(1), ink: outline(disc(1), { w: 1.1, seed: seed + 80 + k }) + outline(disc(0.55), { w: 0.6, seed: seed + 82 + k }) + outline(disc(0.18), { w: 0.9, seed: seed + 84 + k }) };
	});
	const sheen = offset(run, -r * 0.48);
	const sheenCut = sheen.slice(Math.floor(n * 0.06), Math.floor(n * 0.94));
	return {
		body,
		fill: shape(body),
		tone: hatch(lower, 1.25, 1.9, seed + 1, { cluster: 3, skip: 0.12, trim: 0.25 }) + hatch(lower, 2.25, 2.3, seed + 2, { cluster: 3, skip: 0.45, trim: 0.4 }),
		sheen: line(sheenCut, { w: 2, seed: seed + 3, over: 0.2, wobble: 0.9 }),
		marks: grain.join('') + dark.join('') + knots.map((k) => k.ink).join(''),
		pale: pale.join('') + faces.map((f) => shape(f.disc)).join(''),
		cores: knots.map((k) => shape(k.core)).join(''),
		ink: outline(body, { w: 1.6, heavy: 1.5, seed: seed + 4 }) + faces.map((f) => f.ink).join(''),
	};
}

const lengthOf = (pts: P[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);

/** A broken end: a jagged lip of wood and long fibres peeling out past it, pointing along `dir`. */
export function splinters(end: P, dir: P, r: number, seed: number) {
	const rnd = seeded(seed);
	const n: P = [-dir[1], dir[0]];
	const at = (along: number, across: number): P => [end[0] + dir[0] * along + n[0] * across, end[1] + dir[1] * along + n[1] * across];
	const lip: P[] = [];
	for (let i = 0; i <= 8; i++) {
		const across = -r + (2 * r * i) / 8;
		lip.push(at(i % 2 ? r * (0.3 + rnd() * 0.6) : -r * 0.1, across));
	}
	const fibres = Array.from({ length: 6 }, (_, i) => {
		const across = -r * 0.8 + ((1.6 * r) / 5) * i + (rnd() - 0.5) * 2;
		const len = r * (0.7 + rnd() * 1.4);
		const curl = (rnd() - 0.5) * r * 0.8;
		return [at(0, across), at(len * 0.6, across + curl * 0.4), at(len, across + curl)] as P[];
	});
	return {
		lip,
		fibres: fibres.map((f, i) => stroke(curve(f, 4), { w: 1 + rnd() * 0.8, seed: seed + 10 + i, over: 0.2 })).join(''),
		fibreFill: fibres.map((f) => shape([...offset(curve(f, 3), 1.2), ...offset(curve(f, 3), -1.2).reverse()])).join(''),
	};
}

/** A stick half: bark from `run`'s start to its end, ending in a broken, splintered lip. */
export function brokenHalf(run: P[], r: number, seed: number, nodes: number[]) {
	const stick = willow(run, r, seed, nodes, [true, false]);
	const end = run.at(-1)!;
	const prev = run.at(-2)!;
	const l = Math.hypot(end[0] - prev[0], end[1] - prev[1]) || 1;
	const dir: P = [(end[0] - prev[0]) / l, (end[1] - prev[1]) / l];
	const split = splinters(end, dir, r, seed + 500);
	return {
		...stick,
		fill: stick.fill + shape(split.lip) + split.fibreFill,
		inner: shape(split.lip),
		ink: stick.ink + outline(split.lip, { w: 1, seed: seed + 600 }) + split.fibres,
	};
}
