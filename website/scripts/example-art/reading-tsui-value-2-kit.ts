// The pen for the capybara and the fruit robot: pieces are stacked back to front, each filled so it hides the ones behind.
import { writeFileSync } from 'node:fs';
import { hatch, line, outline, pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';

export type { P };
const INK = '#2d2a24';
const CREAM = '#ebe2cc';

/** A smooth curve through every point. */
export function curve(points: P[], closed = true, steps = 9): P[] {
	const n = points.length;
	const at = (i: number) => (closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!);
	const out: P[] = [];
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const mix = (j: 0 | 1) =>
				0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
			out.push([mix(0), mix(1)]);
		}
	}
	if (!closed) out.push(points[n - 1]!);
	return out;
}

/** The right half of a shape, top to bottom, mirrored about `cx`. */
export const mirror = (half: P[], cx: number): P[] => [
	...half.map(([x, y]) => [cx + x, y] as P),
	...half.filter(([x]) => x !== 0).reverse().map(([x, y]) => [cx - x, y] as P),
];
export const shift = (points: P[], dx: number, dy: number): P[] => points.map(([x, y]) => [x + dx, y + dy]);
export const turn = (points: P[], deg: number, [ox, oy]: P): P[] => {
	const a = (deg * Math.PI) / 180;
	return points.map(([x, y]) => [ox + (x - ox) * Math.cos(a) - (y - oy) * Math.sin(a), oy + (x - ox) * Math.sin(a) + (y - oy) * Math.cos(a)]);
};

/** `on` is dark ink on a pastel in both themes; `page` is ink that turns to chalk in dark. */
export type Ink = 'on' | 'page';

export class Drawing {
	parts: string[] = [];
	seed: number;
	constructor(seed: number) {
		this.seed = seed;
	}
	fill(points: P[], colour: string, opacity = 1) {
		this.parts.push(`<path fill="${colour}"${opacity < 1 ? ` opacity="${opacity}"` : ''} d="${pathOf(points, true)}"/>`);
	}
	/** Filled with the page's own ink. */
	solid(points: P[], ink: Ink = 'on') {
		this.parts.push(`<path class="${ink}" d="${pathOf(points, true)}"/>`);
	}
	paper(points: P[]) {
		this.parts.push(`<path class="paper" d="${pathOf(points, true)}"/>`);
	}
	edge(points: P[], w = 2, ink: Ink = 'on') {
		this.parts.push(`<path class="${ink}" d="${outline(points, { w, heavy: 0.7, wobble: 0.45, over: 0.4, seed: this.seed++ })}"/>`);
	}
	line(points: P[], w = 1.6, ink: Ink = 'on') {
		this.parts.push(`<path class="${ink}" d="${line(points, { w, wobble: 0.35, over: 0.5, seed: this.seed++ })}"/>`);
	}
	shade(points: P[], angle = -0.9, gap = 4, ink: Ink = 'on') {
		this.parts.push(`<path class="${ink}-hatch" d="${hatch(points, angle, gap, this.seed++, { trim: 0.4, skip: 0.12 })}"/>`);
	}
	piece(points: P[], colour: string, w = 2) {
		this.fill(points, colour);
		this.edge(points, w);
	}
	/** Everything `draw` adds, moved to its frame of a strip. */
	frame(dx: number, draw: () => void) {
		const from = this.parts.length;
		draw();
		this.parts.splice(from, Infinity, `<g transform="translate(${dx} 0)">${this.parts.slice(from).join('')}</g>`);
	}
	save(name: string, box: string) {
		const style =
			`.on,.page{fill:${INK}}.paper{fill:#fffaf0}.on-hatch,.page-hatch{fill:none;stroke:${INK};stroke-width:.9;stroke-linecap:round;opacity:.55}.chalk{fill:none}` +
			`@media(prefers-color-scheme:dark){.page{fill:${CREAM}}.paper{fill:#35322b}.page-hatch{stroke:${CREAM}}.chalk{stroke:${CREAM};stroke-width:2.4;stroke-linejoin:round}}`;
		writeFileSync(
			new URL(`../../public/examples/ink/${name}.svg`, import.meta.url),
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><style>${style}</style>${this.parts.join('')}</svg>\n`,
		);
	}
	/** A chalk rim that only shows in dark, for black things on the dark page. */
	chalk(points: P[]) {
		this.parts.push(`<path class="chalk" d="${pathOf(points, true)}"/>`);
	}
}
