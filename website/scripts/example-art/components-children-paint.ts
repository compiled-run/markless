// Painting helpers for the Components "put your own markup inside a component" takes 3 and 4 (the television and the darkroom tray).
import { arc, dot, draw, loop, shade, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

export { arc, dot, draw, loop, shade, ellipse };
export type { P };

/** A sheet whose parts stack in the order they are added: each is its fill, then its outline. */
export class Paint {
	s: Sheet;
	marks: string[] = [];
	constructor(seed: number) {
		this.s = sheet(seed);
	}
	/** A filled part with a dark outline, the same in both themes. */
	part(poly: P[], colour: string, w = 1.4, hatched = false) {
		this.fill(poly, colour);
		this.ink(() => {
			loop(this.s, poly, w);
			if (hatched) shade(this.s, poly, -0.9, 3);
		});
	}
	/** Dark ink on top of what is there, in both themes. */
	ink(marks: () => void) {
		this.marks.push(onAccent(this.s, marks));
	}
	/** Ink in the page's own colour: dark on light paper, chalk on dark. */
	chalk(marks: () => void) {
		const [ink, hatch] = [this.s.ink.length, this.s.hatch.length];
		marks();
		this.marks.push(`<path class="h" d="${this.s.hatch.slice(hatch)}"/><path class="i" d="${this.s.ink.slice(ink)}"/>`);
		this.s.ink = this.s.ink.slice(0, ink);
		this.s.hatch = this.s.hatch.slice(0, hatch);
	}
	/** A fill with no outline. */
	fill(poly: P[], colour: string, opacity = 1) {
		this.marks.push(`<path fill="${colour}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ''} d="${wash(poly, this.s.seed++, 0.3, 0.4)}"/>`);
	}
	/** A flat fill with an exact edge, for shapes that must meet a line. */
	flat(poly: P[], colour: string, opacity = 1) {
		this.marks.push(`<path fill="${colour}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ''} d="${pathOf(poly, true)}"/>`);
	}
	/** Ink lifted out of the sheet and filled in one colour, in both themes. */
	colour(colour: string, marks: () => void) {
		const at = this.s.ink.length;
		marks();
		this.marks.push(`<path fill="${colour}" d="${this.s.ink.slice(at)}"/>`);
		this.s.ink = this.s.ink.slice(0, at);
	}
	raw(markup: string) {
		this.marks.push(markup);
	}
	done(view: string, paper: P[][] = []): string {
		return finish(this.s, view, paper, this.marks.join(''));
	}
}

/** A limb, braid or strap as one closed outline round the polyline, r wide on each side. */
export function capsule(pts: P[], r: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	pts.forEach((p, i) => {
		const a = pts[Math.max(0, i - 1)] ?? p;
		const b = pts[Math.min(pts.length - 1, i + 1)] ?? p;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [dx, dy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
		left.push([p[0] - dy * r, p[1] + dx * r]);
		right.push([p[0] + dy * r, p[1] - dx * r]);
	});
	const start = pts[0] ?? [0, 0];
	const end = pts[pts.length - 1] ?? start;
	const cap = (c: P, from: P): P[] => {
		const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
		return Array.from({ length: 5 }, (_, k): P => {
			const a = a0 - (Math.PI * (k + 1)) / 6;
			return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
		});
	};
	return [...left, ...cap(end, left[left.length - 1] ?? end), ...right.reverse(), ...cap(start, right[right.length - 1] ?? start)];
}

export const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export const shift = (pts: P[], dx: number, dy: number, k = 1): P[] => pts.map(([x, y]): P => [dx + x * k, dy + y * k]);

export function random(seed: number) {
	let n = seed;
	return () => {
		n = (n * 16807) % 2147483647;
		return n / 2147483647;
	};
}

// Marker-pen capitals and digits, 4 wide and 6 tall.
const GLYPHS: Record<string, P[][]> = {
	'0': [[[2, 0], [3.8, 1], [4, 3], [3.8, 5], [2, 6], [0.2, 5], [0, 3], [0.2, 1], [2, 0]]],
	'1': [[[0.9, 1.3], [2.3, 0], [2.3, 6]]],
	'2': [[[0.2, 1.4], [1.3, 0.1], [3, 0.2], [3.8, 1.5], [3.3, 2.9], [0.2, 6], [4, 6]]],
	'3': [[[0.3, 0.4], [3.6, 0.3], [1.7, 2.7], [3.4, 3.3], [3.9, 4.8], [2.7, 6], [0.2, 5.6]]],
	'4': [[[3, 6], [3, 0], [0, 4.2], [4, 4.2]]],
	'5': [[[3.8, 0.2], [0.6, 0.2], [0.3, 2.8], [2.6, 2.4], [3.9, 3.8], [3.4, 5.6], [1.6, 6], [0.2, 5.4]]],
	'6': [[[3.4, 0.3], [1.6, 0.3], [0.2, 2.4], [0.2, 4.8], [1.8, 6], [3.6, 5.2], [3.6, 3.6], [2, 2.9], [0.3, 3.8]]],
	'7': [[[0, 0.2], [4, 0.2], [1.6, 6]]],
	'8': [
		[[2, 0], [3.5, 0.8], [3.3, 2.2], [2, 2.9], [0.7, 2.2], [0.5, 0.8], [2, 0]],
		[[2, 2.9], [3.8, 3.9], [3.7, 5.4], [2, 6], [0.3, 5.4], [0.2, 3.9], [2, 2.9]],
	],
	'9': [[[3.6, 2.4], [2.2, 3.1], [0.4, 2.2], [0.6, 0.6], [2.2, 0], [3.7, 0.9], [3.7, 3.4], [2.6, 5.6], [0.6, 6]]],
	D: [[[0, 0], [0, 6]], [[0, 0], [2, 0], [3.8, 1.4], [4, 3], [3.8, 4.6], [2, 6], [0, 6]]],
	E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
	V: [[[0, 0], [2, 6], [4, 0]]],
	S: [[[3.8, 0.8], [2.4, 0], [1, 0.2], [0.2, 1.4], [1, 2.6], [3, 3.2], [3.9, 4.6], [3, 5.8], [1.4, 6], [0.1, 5.2]]],
	T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
	O: [[[2, 0], [3.9, 1], [4.1, 3], [3.9, 5], [2, 6], [0.1, 5], [-0.1, 3], [0.1, 1], [2, 0]]],
	P: [[[0, 6], [0, 0], [2.6, 0], [3.9, 1], [3.9, 2.4], [2.6, 3.3], [0, 3.3]]],
	F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
	I: [[[2, 0], [2, 6]], [[0.8, 0], [3.2, 0]], [[0.8, 6], [3.2, 6]]],
	X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
};

/** Marker lettering with its top-left at (x, y), `h` tall, as crisp strokes: dark in both themes, or the page's ink with `chalk`. */
export function letters(p: Paint, text: string, x: number, y: number, h: number, w = 0.5, chalk = false) {
	const k = h / 6;
	let d = '';
	let at = x;
	for (const ch of text) {
		for (const stroke of GLYPHS[ch] ?? []) d += 'M' + stroke.map(([gx, gy]) => `${(at + gx * k).toFixed(2)} ${(y + gy * k).toFixed(2)}`).join('L');
		at += 5.4 * k;
	}
	const paint = chalk ? 'class="tc"' : 'stroke="#2d2a24"';
	p.raw(`<path fill="none" ${paint} stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`);
}

/** The style the `chalk` lettering needs, added once to a sheet. */
export const CHALK_TEXT = '<style>.tc{stroke:#2d2a24}@media(prefers-color-scheme:dark){.tc{stroke:#ebe2cc}}</style>';

export const lettersWidth = (text: string, h: number) => (text.length * 5.4 - 1.4) * (h / 6);

export const ring = (cx: number, cy: number, r: number, from: number, to: number, steps = 16) => arc(cx, cy, r, r, from, to, steps);
