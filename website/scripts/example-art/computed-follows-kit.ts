// Shared bits for the Computed "a computed follows what it reads" drawings: paper under the ink, and dark ink on pastels in both themes.
import { svg } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';

export const GREEN = '#8fc07a';
export const BLUE = '#7fb0d8';
export const ORANGE = '#f4b26b';
/** Light paper as a pastel: it stays light in dark mode, for what is white whatever the theme. */
export const CREAM = '#f6efdc';

const DARK = '#2d2a24';
/** The paper fill alone, for drawings assembled by hand. */
export const PAPER = '<style>.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}</style>';
const STYLE =
	`<style>.p{fill:oklch(.914 .033 79)}.oa{fill:${DARK}}.oah{fill:none;stroke:${DARK};stroke-width:.7;stroke-linecap:round;opacity:.75}` +
	'@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}[opacity=".85"]{opacity:1}}</style>';

export const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Runs `marks` on the sheet and lifts what it drew out, to sit on a pastel in dark ink. */
export function onAccent(s: Sheet, marks: () => void): string {
	const [ink, hatch] = [s.ink.length, s.hatch.length];
	marks();
	const out = `<path class="oah" d="${s.hatch.slice(hatch)}"/><path class="oa" d="${s.ink.slice(ink)}"/>`;
	s.ink = s.ink.slice(0, ink);
	s.hatch = s.hatch.slice(0, hatch);
	return out;
}

/** The finished drawing: paper under `paper`, the sheet's washes and ink, then dark-ink `marks` on its pastels. */
export function finish(s: Sheet, view: string, paper: P[][] = [], marks = ''): string {
	const fill = paper.length ? `<path class="p" d="${paper.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, view)
		.replace('<style>', STYLE + '<style>')
		.replace('</style>', `</style>${fill}`)
		.replace('</svg>', `${marks}</svg>`);
}
