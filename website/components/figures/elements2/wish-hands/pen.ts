// The ink helpers at 0.36 scale with relative path data, so the wish figures' bark, print and hands fit the frozen-art budget; same hand as conditionals2/pen.ts.
import { hatch as rawHatch, outline as rawOutline, pathOf, stroke as rawStroke, wash as rawWash } from '../../ink/ink.ts';
import type { HatchOptions, P, Pen } from '../../ink/ink.ts';

export type { P };
export { arc, box, curve, ellipse, offset } from '../../conditionals2/pen.ts';
export const S = 0.36;

const down = (pts: P[]): P[] => pts.map(([x, y]) => [x * S, y * S]);
const pen = (p: Pen): Pen => ({ ...p, w: p.w * S, wobble: (p.wobble ?? 0.7) * S, over: (p.over ?? 2.2) * S, ...(p.centre ? { centre: [p.centre[0] * S, p.centre[1] * S] as P } : {}) });

const num = (v: number) => {
	const r = Math.round(v * 10) / 10;
	return (r === 0 ? '0' : String(r)).replace(/^(-?)0\./, '$1.');
};

/** Rewrites L/Q path data as relative commands with short numbers; each M stays absolute so pieces can be joined. */
export function compact(d: string): string {
	let out = '';
	let x = 0;
	let y = 0;
	let sx = 0;
	let sy = 0;
	let last = '';
	const pair = (a: number, b: number) => {
		const s = num(a);
		const t = num(b);
		return s + (t.startsWith('-') ? '' : ' ') + t;
	};
	const join = (s: string) => (out && !/[a-zA-Z]$/.test(out) && !s.startsWith('-') ? ' ' : '') + s;
	for (const [, cmd, args] of d.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
		const n = (args ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
		if (cmd === 'Z') {
			out += 'z';
			x = sx;
			y = sy;
			last = 'z';
			continue;
		}
		const step = cmd === 'Q' ? 4 : 2;
		if (cmd === 'M' && n.length >= 2) {
			x = Math.round(n[0]! * 10) / 10;
			y = Math.round(n[1]! * 10) / 10;
			sx = x;
			sy = y;
			out += 'M' + pair(x, y);
			last = 'm';
			n.splice(0, 2);
		}
		for (let i = 0; i + step <= n.length; i += step) {
			const tx = n[i + step - 2]!;
			const ty = n[i + step - 1]!;
			const rx = Math.round((tx - x) * 10) / 10;
			const ry = Math.round((ty - y) * 10) / 10;
			const c = cmd === 'Q' ? 'q' : 'l';
			const end = pair(rx, ry);
			const body = cmd === 'Q' ? pair(Math.round((n[i]! - x) * 10) / 10, Math.round((n[i + 1]! - y) * 10) / 10) + (end.startsWith('-') ? '' : ' ') + end : end;
			if (c === last) out += join(body);
			else out += c + body;
			last = c;
			x += rx;
			y += ry;
		}
	}
	return out;
}

export const stroke = (pts: P[], p: Pen) => compact(rawStroke(down(pts), pen(p)));
export const outline = (pts: P[], p: Pen, closed = true) => compact(rawOutline(down(pts), pen(p), closed));
export const line = (pts: P[], p: Pen) => compact(rawOutline(down(pts), pen(p), false));
export const hatch = (poly: P[], angle: number, gap: number, seed: number, options: HatchOptions = {}) => compact(rawHatch(down(poly), angle, gap * S, seed, options));
export const wash = (poly: P[], seed: number, grow = 2.5, rough = 3) => compact(rawWash(down(poly), seed, grow * S, rough * S));
/** A plain path for a fill, at scale. */
export const shape = (pts: P[], closed = true) => compact(pathOf(down(pts), closed));
/** A design-unit number or point at scale, rounded. */
export const at = (v: number) => Math.round(v * S * 10) / 10;
export const pt = ([x, y]: P): P => [at(x), at(y)];
