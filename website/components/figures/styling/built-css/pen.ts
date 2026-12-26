// The ink helpers at three eighths of design size, so code sizes stay whole numbers and four sheets and two cards fit the frozen-art budget; same hand as lists2/lineup/pen.ts.
import { hatch as rawHatch, outline as rawOutline, pathOf, r1, stroke as rawStroke, wash as rawWash } from '../../ink/ink.ts';
import type { HatchOptions, P, Pen } from '../../ink/ink.ts';

export type { P };
export { curve } from '../../conditionals2/pen.ts';
export { ellipse, roundRect } from '../../ink/desk.ts';
export const S = 0.375;

const down = (pts: P[]): P[] => pts.map(([x, y]) => [x * S, y * S]);
const pen = (p: Pen): Pen => ({ ...p, w: p.w * S, wobble: (p.wobble ?? 0.7) * S, over: (p.over ?? 2.2) * S, ...(p.centre ? { centre: [p.centre[0] * S, p.centre[1] * S] as P } : {}) });

export const stroke = (pts: P[], p: Pen) => rawStroke(down(pts), pen(p));
export const outline = (pts: P[], p: Pen, closed = true) => rawOutline(down(pts), pen(p), closed);
export const line = (pts: P[], p: Pen) => rawOutline(down(pts), pen(p), false);
export const hatch = (poly: P[], angle: number, gap: number, seed: number, options: HatchOptions = {}) => rawHatch(down(poly), angle, gap * S, seed, options);
export const wash = (poly: P[], seed: number, grow = 2.5, rough = 3) => rawWash(down(poly), seed, grow * S, rough * S);
export const shape = (pts: P[], closed = true) => pathOf(down(pts), closed);
export const at = (v: number) => r1(v * S);
