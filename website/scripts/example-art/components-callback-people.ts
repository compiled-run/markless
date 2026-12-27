// People and painting helpers shared by the Components "let a component tell you what happened" takes (the bus and the rollercoaster).
import { YELLOW, arc, dot, draw, loop, shade, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

export const SKIN = ['#f4d8bd', '#e2b48a', '#c98f62', '#a56c48', '#8a5636'] as const;
export const HAIR = '#3a322b';
export const GREY = '#d9d4ca';
export const WHITE = '#f6f1e6';

/** A sheet whose parts stack in the order they are added: each is its fill, then its dark outline. */
export class Paint {
	s: Sheet;
	marks: string[] = [];
	constructor(seed: number) {
		this.s = sheet(seed);
	}
	part(poly: P[], colour: string, w = 1.4, hatched = false) {
		this.marks.push(`<path fill="${colour}" d="${wash(poly, this.s.seed++, 0.4, 0.5)}"/>`);
		this.ink(() => {
			loop(this.s, poly, w);
			if (hatched) shade(this.s, poly, -0.9, 3);
		});
	}
	/** Dark ink drawn on top of what is there, in both themes. */
	ink(marks: () => void) {
		this.marks.push(onAccent(this.s, marks));
	}
	/** A fill with no outline. */
	fill(poly: P[], colour: string) {
		this.marks.push(`<path fill="${colour}" d="${wash(poly, this.s.seed++, 0.3, 0.4)}"/>`);
	}
	/** Raw SVG added at this point in the stack. */
	raw(markup: string) {
		this.marks.push(markup);
	}
	done(view: string, paper: P[][] = []): string {
		return finish(this.s, view, paper, this.marks.join(''));
	}
}

/** A limb or strap as one closed outline round the polyline, r wide on each side. */
export function capsule(pts: P[], r: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	for (let i = 0; i < pts.length; i++) {
		const a = pts[Math.max(0, i - 1)] ?? pts[i];
		const b = pts[Math.min(pts.length - 1, i + 1)] ?? pts[i];
		const p = pts[i];
		if (!a || !b || !p) continue;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [dx, dy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
		left.push([p[0] - dy * r, p[1] + dx * r]);
		right.push([p[0] + dy * r, p[1] - dx * r]);
	}
	const end = pts[pts.length - 1] ?? [0, 0];
	const start = pts[0] ?? [0, 0];
	const cap = (c: P, from: P, to: P): P[] => {
		const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
		return Array.from({ length: 5 }, (_, k) => {
			const a = a0 - (Math.PI * (k + 1)) / 6;
			return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] as P;
		}).concat([to]);
	};
	const l1 = left[left.length - 1] ?? end;
	const r1 = right[right.length - 1] ?? end;
	const l0 = left[0] ?? start;
	const r0 = right[0] ?? start;
	return [...left, ...cap(end, l1, r1).slice(0, -1), ...right.reverse(), ...cap(start, r0, l0).slice(0, -1)];
}

export type Hair =
	| 'bun'
	| 'perm'
	| 'curly'
	| 'kufi'
	| 'turban'
	| 'pigtails'
	| 'ponytail'
	| 'buzz'
	| 'bob'
	| 'shaved'
	| 'locs'
	| 'side';

export type Face = {
	skin: string;
	hair: Hair;
	hairColour?: string;
	/** A second colour: the turban's cloth, the kufi's thread, the hair ties. */
	cloth?: string;
	eyes?: 'dots' | 'tired' | 'wide' | 'shut' | 'sunglasses';
	glasses?: boolean;
	mouth?: 'smile' | 'grin' | 'braces' | 'flat' | 'open' | 'tight';
	beard?: string;
	moustache?: string;
	earrings?: boolean;
	headphones?: string;
	/** Which way the head turns, -1 to 1. */
	turn?: number;
};

/** A head front-on at (cx, cy), r is the half-width of the face. */
export function head(p: Paint, cx: number, cy: number, r: number, f: Face) {
	const rx = r;
	const ry = r * 1.14;
	const s = p.s;
	const hc = f.hairColour ?? HAIR;
	const t = f.turn ?? 0;
	const fx = cx + t * r * 0.18;

	// What sits behind the face.
	if (f.hair === 'ponytail') p.part(capsule([[cx + rx * 0.7, cy - ry * 0.6], [cx + rx * 1.5, cy - ry * 0.1], [cx + rx * 1.6, cy + ry * 0.8]], r * 0.28), hc);
	if (f.hair === 'pigtails')
		for (const side of [-1, 1]) {
			p.part(ellipse(cx + side * rx * 1.15, cy - ry * 0.05, r * 0.34, r * 0.46, 14), hc);
			p.part(ellipse(cx + side * rx * 0.96, cy - ry * 0.3, r * 0.14, r * 0.14, 10), f.cloth ?? YELLOW, 1);
		}
	if (f.hair === 'locs')
		for (let i = -3; i <= 3; i++) {
			if (Math.abs(i) < 2) continue;
			const x = cx + i * rx * 0.36;
			p.part(capsule([[x, cy - ry * 0.4], [x + i * 0.6, cy + ry * 0.6], [x + i * 1.2, cy + ry * 1.35]], r * 0.13), hc, 1);
		}
	if (f.hair === 'bob') p.part([...arc(cx, cy - ry * 0.1, rx * 1.2, ry * 1.1, 180, 360, 18), [cx + rx * 1.22, cy + ry * 0.7], [cx - rx * 1.22, cy + ry * 0.7]], hc);
	if (f.hair === 'bun') p.part(ellipse(cx, cy - ry * 1.1, r * 0.48, r * 0.38, 16), hc);
	if (f.headphones) p.part(capsule(arc(cx, cy - ry * 0.05, rx * 1.18, ry * 1.12, 185, 355, 14), r * 0.09), f.headphones, 1);

	// Ears, the face, the neck shadow.
	for (const side of [-1, 1]) p.part(ellipse(cx + side * rx * 0.98, cy + ry * 0.08, r * 0.2, r * 0.27, 10), f.skin, 1.1);
	const face = ellipse(cx, cy, rx, ry, 36);
	p.part(face, f.skin, 1.5);
	p.ink(() => shade(s, arc(cx, cy, rx, ry, 25, 100, 10).concat([[cx + rx * 0.5, cy + ry * 0.4]]), -0.9, 3.2));

	// Hair over the top of the head.
	const crown = (drop: number, lift = 1.08): P[] => [
		...arc(cx, cy - ry * 0.02, rx * 1.06, ry * lift, 180, 360, 18),
		[cx + rx * 1.04, cy - ry * drop],
		[cx + rx * 0.4, cy - ry * (drop + 0.28)],
		[cx - rx * 0.3, cy - ry * (drop + 0.22)],
		[cx - rx * 1.04, cy - ry * drop],
	];
	if (f.hair === 'bun' || f.hair === 'pigtails' || f.hair === 'ponytail' || f.hair === 'side' || f.hair === 'bob' || f.hair === 'locs') {
		p.part(crown(0.2), hc);
		if (f.hair === 'side') p.ink(() => draw(s, [[cx - rx * 0.4, cy - ry * 0.98], [cx - rx * 0.3, cy - ry * 0.5]], 0.8));
		if (f.hair === 'bun') p.ink(() => draw(s, arc(cx, cy - ry * 0.4, rx * 0.8, ry * 0.5, 200, 340, 8), 0.7));
	}
	if (f.hair === 'perm' || f.hair === 'curly') {
		const n = f.hair === 'perm' ? 11 : 9;
		const curls: P[][] = [];
		for (let i = 0; i < n; i++) {
			const a = Math.PI + (i / (n - 1)) * Math.PI;
			const reach = f.hair === 'curly' ? 1.12 : 1.04;
			curls.push(ellipse(cx + Math.cos(a) * rx * reach, cy - ry * 0.1 + Math.sin(a) * ry * reach, r * 0.3, r * 0.27, 10));
		}
		p.part(crown(0.25, 1.12), hc);
		for (const c of curls) p.part(c, hc, 1);
	}
	if (f.hair === 'buzz') {
		const cap = crown(0.42, 1.02);
		p.fill(cap, hc);
		p.ink(() => {
			draw(s, arc(cx, cy - ry * 0.02, rx * 1.06, ry * 1.02, 180, 360, 18), 1.1);
			draw(s, [[cx - rx * 1.04, cy - ry * 0.42], [cx, cy - ry * 0.62], [cx + rx * 1.04, cy - ry * 0.42]], 0.8);
		});
	}
	if (f.hair === 'shaved') p.ink(() => draw(s, arc(cx - rx * 0.3, cy - ry * 0.7, rx * 0.3, ry * 0.12, 200, 300, 6), 0.8));
	if (f.hair === 'kufi') {
		const cap: P[] = [...arc(cx, cy - ry * 0.45, rx * 1.02, ry * 0.62, 180, 360, 18), [cx + rx * 1.02, cy - ry * 0.36], [cx - rx * 1.02, cy - ry * 0.36]];
		p.part(cap, f.cloth ?? WHITE, 1.4);
		p.ink(() => {
			draw(s, [[cx - rx, cy - ry * 0.5], [cx + rx, cy - ry * 0.5]], 0.8);
			for (let i = -3; i <= 3; i++) dot(s, cx + i * rx * 0.26, cy - ry * 0.72 + Math.abs(i) * 0.6, 0.7);
		});
	}
	if (f.hair === 'turban') {
		const cloth = f.cloth ?? '#5d8fc0';
		const wrap: P[] = [...arc(cx, cy - ry * 0.4, rx * 1.18, ry * 0.95, 180, 360, 20), [cx + rx * 1.12, cy - ry * 0.25], [cx + rx * 0.4, cy - ry * 0.48], [cx, cy - ry * 0.3], [cx - rx * 0.4, cy - ry * 0.48], [cx - rx * 1.12, cy - ry * 0.25]];
		p.part(wrap, cloth, 1.5);
		p.ink(() => {
			draw(s, [[cx - rx * 0.95, cy - ry * 0.6], [cx - rx * 0.1, cy - ry * 1.1], [cx + rx * 0.4, cy - ry * 1.28]], 0.9);
			draw(s, [[cx + rx * 0.95, cy - ry * 0.55], [cx + rx * 0.05, cy - ry * 0.95], [cx - rx * 0.5, cy - ry * 1.2]], 0.9);
			draw(s, [[cx - rx * 0.9, cy - ry * 0.85], [cx - rx * 0.3, cy - ry * 1.22]], 0.8);
		});
	}

	// The face.
	const ey = cy - ry * 0.08;
	const ex = rx * 0.4;
	const eyes = f.eyes ?? 'dots';
	p.ink(() => {
		for (const side of [-1, 1]) {
			const x = fx + side * ex;
			if (eyes === 'dots') dot(s, x, ey, r * 0.085);
			if (eyes === 'wide') {
				loop(s, ellipse(x, ey, r * 0.17, r * 0.2, 12), 0.8);
				dot(s, x, ey + 0.3, r * 0.07);
			}
			if (eyes === 'tired') {
				draw(s, [[x - r * 0.17, ey - 0.5], [x + r * 0.17, ey - 0.5]], 1);
				dot(s, x, ey + r * 0.05, r * 0.06);
				draw(s, arc(x, ey + r * 0.12, r * 0.15, r * 0.06, 20, 160, 5), 0.6);
			}
			if (eyes === 'shut') draw(s, arc(x, ey - r * 0.05, r * 0.15, r * 0.1, 20, 160, 6), 1);
			if (eyes !== 'sunglasses' && eyes !== 'shut') draw(s, arc(x, ey - r * 0.32, r * 0.18, r * 0.07, 200, 340, 5), 0.8);
		}
		if (f.glasses) {
			for (const side of [-1, 1]) loop(s, ellipse(fx + side * ex, ey, r * 0.27, r * 0.24, 14), 0.9);
			draw(s, [[fx - ex + r * 0.27, ey], [fx + ex - r * 0.27, ey]], 0.8);
		}
	});
	if (eyes === 'sunglasses') {
		for (const side of [-1, 1]) p.part([[fx + side * ex - r * 0.3, ey - r * 0.2], [fx + side * ex + r * 0.3, ey - r * 0.2], [fx + side * ex + r * 0.24, ey + r * 0.16], [fx + side * ex - r * 0.24, ey + r * 0.16]], '#2d2a24', 1);
		p.ink(() => draw(s, [[fx - ex + r * 0.3, ey - r * 0.12], [fx + ex - r * 0.3, ey - r * 0.12]], 1));
	}

	const my = cy + ry * 0.5;
	const mouth = f.mouth ?? 'smile';
	// A beard along the jaw and chin, under the mouth, and the moustache over it.
	if (f.beard) {
		const jaw: P[] = [...arc(cx, cy + ry * 0.05, rx * 1.02, ry * 1.06, 4, 176, 16), [cx - rx * 0.9, cy + ry * 0.3], [fx - r * 0.3, my + r * 0.16], [fx + r * 0.3, my + r * 0.16], [cx + rx * 0.9, cy + ry * 0.3]];
		p.part(jaw, f.beard, 1.2);
		p.part([[fx - r * 0.4, my - r * 0.12], [fx, my - r * 0.26], [fx + r * 0.4, my - r * 0.12], [fx + r * 0.26, my - r * 0.02], [fx - r * 0.26, my - r * 0.02]], f.beard, 1);
	}
	p.ink(() => {
		draw(s, [[fx + r * 0.02, ey + r * 0.12], [fx - r * 0.12, ey + r * 0.42], [fx + r * 0.08, ey + r * 0.45]], 0.9);
		if (mouth === 'smile') draw(s, arc(fx, my - r * 0.18, r * 0.32, r * 0.2, 20, 160, 8), 1.1);
		if (mouth === 'flat') draw(s, [[fx - r * 0.22, my], [fx + r * 0.22, my]], 1.1);
		if (mouth === 'tight') draw(s, [[fx - r * 0.26, my + r * 0.04], [fx - r * 0.08, my - r * 0.03], [fx + r * 0.08, my + r * 0.03], [fx + r * 0.26, my - r * 0.04]], 1);
		if (mouth === 'open') loop(s, ellipse(fx, my, r * 0.14, r * 0.18, 10), 1);
	});
	if (mouth === 'grin' || mouth === 'braces') {
		const lips = [...arc(fx, my - r * 0.2, r * 0.38, r * 0.34, 10, 170, 10)];
		p.part(lips, WHITE, 1.1);
		p.ink(() => {
			draw(s, [[fx - r * 0.36, my - r * 0.12], [fx + r * 0.36, my - r * 0.12]], 0.8);
			if (mouth === 'braces') {
				draw(s, [[fx - r * 0.3, my - r * 0.02], [fx + r * 0.3, my - r * 0.02]], 0.7);
				for (let i = -2; i <= 2; i++) dot(s, fx + i * r * 0.12, my - r * 0.02, r * 0.045);
			}
		});
	}
	if (f.moustache) p.part([[fx - r * 0.34, my - r * 0.2], [fx, my - r * 0.3], [fx + r * 0.34, my - r * 0.2], [fx + r * 0.2, my - r * 0.1], [fx - r * 0.2, my - r * 0.1]], f.moustache, 1);
	if (f.earrings)
		for (const side of [-1, 1]) p.ink(() => loop(s, ellipse(cx + side * rx * 0.98, cy + ry * 0.5, r * 0.12, r * 0.15, 10), 0.9));
	if (f.headphones)
		for (const side of [-1, 1]) p.part(ellipse(cx + side * rx * 1.08, cy + ry * 0.05, r * 0.26, r * 0.34, 14), f.headphones, 1.2);
}
