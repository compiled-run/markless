// Shared bits for the Events "wake without a person" drawings: paper fills under the ink, and a few shapes they all use.
import { svg } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';

export const GREEN = '#8fc07a';
export const BLUE = '#7fb0d8';
export const RED = '#e07a6a';

const PAPER =
	'<style>.p{fill:oklch(.914 .033 79)}.d{fill:#2d2a24;opacity:.82}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.d{fill:#000;opacity:.5}}</style>';

/** The drawing, with paper under `shapes` so it hides what is behind it, and shadow under `dark`. */
export function filled(s: Sheet, box: string, shapes: P[][], dark: P[][] = []): string {
	const fill = shapes.length ? `<path class="p" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	const deep = dark.length ? `<path class="d" d="${dark.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, box).replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}${deep}`);
}

/** Adds a second sheet on top of a finished drawing, on paper cut to `shapes`, so it covers the hatching below. */
export function over(drawing: string, s: Sheet, shapes: P[][]): string {
	const fill = `<path class="p" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
	const top = `${fill}${s.wash}<path class="h" d="${s.hatch}"/><path class="i" d="${s.ink}"/>`;
	return drawing.replace('</svg>', `${top}</svg>`);
}

export const box =(x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A sleeper's "z", drawn as one stroke. */
export const zed = (x: number, y: number, size: number): P[] => [[x, y], [x + size, y], [x, y + size], [x + size, y + size]];

/** A wavy horizontal line, for water and steam. */
export const wave = (x0: number, x1: number, y: number, height: number, length: number): P[] =>
	Array.from({ length: Math.ceil((x1 - x0) / 2) + 1 }, (_, i) => {
		const x = Math.min(x1, x0 + i * 2);
		return [x, y + Math.sin(((x - x0) / length) * Math.PI * 2) * height] as P;
	});
