// The ink helpers at half scale: scenes are laid out in design units and drawn at S, so each pen line carries half the points and the frozen art stays small.
import { hatch as rawHatch, outline as rawOutline, pathOf, stroke as rawStroke, wash as rawWash } from '../ink/ink.ts';
import type { HatchOptions, P, Pen } from '../ink/ink.ts';

export type { P };
export const S = 0.5;
const TAU = Math.PI * 2;

const down = (pts: P[]): P[] => pts.map(([x, y]) => [x * S, y * S]);
const pen = (p: Pen): Pen => ({ ...p, w: p.w * S, wobble: (p.wobble ?? 0.7) * S, over: (p.over ?? 2.2) * S, ...(p.centre ? { centre: [p.centre[0] * S, p.centre[1] * S] as P } : {}) });

export const stroke = (pts: P[], p: Pen) => rawStroke(down(pts), pen(p));
export const outline = (pts: P[], p: Pen, closed = true) => rawOutline(down(pts), pen(p), closed);
export const line = (pts: P[], p: Pen) => rawOutline(down(pts), pen(p), false);
export const hatch = (poly: P[], angle: number, gap: number, seed: number, options: HatchOptions = {}) => rawHatch(down(poly), angle, gap * S, seed, options);
export const wash = (poly: P[], seed: number, grow = 2.5, rough = 3) => rawWash(down(poly), seed, grow * S, rough * S);
/** A plain path for a fill or a pencil line, at scale. */
export const shape = (pts: P[], closed = true) => pathOf(down(pts), closed);
/** A design-unit number or point at scale, rounded. */
export const at = (v: number) => Math.round(v * S * 10) / 10;
export const pt = ([x, y]: P): P => [at(x), at(y)];

export const ellipse = (cx: number, cy: number, rx: number, ry: number, steps = 40): P[] => Array.from({ length: steps }, (_, i) => [cx + Math.cos((i / steps) * TAU) * rx, cy + Math.sin((i / steps) * TAU) * ry]);
export const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 24): P[] =>
	Array.from({ length: steps + 1 }, (_, i) => {
		const a = from + ((to - from) * i) / steps;
		return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
	});
export function box(x0: number, y0: number, x1: number, y1: number, r = 0, steps = 4): P[] {
	if (r <= 0) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
	const pts: P[] = [];
	const corners: [number, number, number][] = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]];
	for (const [cx, cy, a0] of corners) for (let i = 0; i <= steps; i++) pts.push([cx + Math.cos(a0 + (i / steps) * (Math.PI / 2)) * r, cy + Math.sin(a0 + (i / steps) * (Math.PI / 2)) * r]);
	return pts;
}
/** A smooth run through a few knots (Catmull-Rom), for hand-laid curves. */
export function curve(knots: P[], per = 8): P[] {
	const out: P[] = [];
	for (let i = 0; i < knots.length - 1; i++) {
		const p0 = knots[Math.max(0, i - 1)]!;
		const p1 = knots[i]!;
		const p2 = knots[i + 1]!;
		const p3 = knots[Math.min(knots.length - 1, i + 2)]!;
		for (let k = 0; k < per; k++) {
			const t = k / per;
			const t2 = t * t;
			const t3 = t2 * t;
			const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
			out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	out.push(knots.at(-1)!);
	return out;
}
/** Points along a run offset sideways by d (positive to the left of travel). */
export function offset(run: P[], d: number): P[] {
	return run.map((p, i) => {
		const a = run[Math.max(0, i - 1)]!;
		const b = run[Math.min(run.length - 1, i + 1)]!;
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
	});
}
