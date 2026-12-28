// Shared bits for the Computed "a computed can read other computeds" drawings: paper under the ink, and dark ink on pastels in both themes.
import { svg } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';

export const BLUE = '#7fb0d8';
export const GREEN = '#8fc07a';
export const RED = '#e07a6a';
export const DARK = '#2d2a24';

const STYLE =
	'<style>.p{fill:oklch(.914 .033 79)}.d{fill:#2d2a24;opacity:.82}' +
	`.oa{fill:${DARK}}.oah{fill:none;stroke:${DARK};stroke-width:.7;stroke-linecap:round;opacity:.75}` +
	'@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.d{fill:#000;opacity:.5}[opacity=".85"]{opacity:1}}</style>';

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

/** The finished drawing: paper under `paper`, shadow under `dark`, the sheet, then dark-ink marks on its pastels. */
export function finish(s: Sheet, view: string, paper: P[][], marks = '', dark: P[][] = []): string {
	const fill = paper.length ? `<path class="p" fill-rule="evenodd" d="${paper.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	const deep = dark.length ? `<path class="d" d="${dark.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, view).replace('</style>', `</style>${fill}${deep}`).replace('<style>', `${STYLE}<style>`).replace('</svg>', `${marks}</svg>`);
}

/** A wavy horizontal line, for water. */
export const wave = (x0: number, x1: number, y: number, height: number, length: number): P[] =>
	Array.from({ length: Math.ceil((x1 - x0) / 2) + 1 }, (_, i) => {
		const x = Math.min(x1, x0 + i * 2);
		return [x, y + Math.sin(((x - x0) / length) * Math.PI * 2) * height] as P;
	});
