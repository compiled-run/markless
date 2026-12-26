// Shared bits for the Computed "give a long expression a name" drawings: marks on a pastel stay dark ink in both themes.
import { svg } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';

const DARK = '#2d2a24';
const ON_ACCENT = `<style>.oa{fill:${DARK}}.oah{fill:none;stroke:${DARK};stroke-width:.7;stroke-linecap:round;opacity:.75}@media(prefers-color-scheme:dark){[opacity=".85"]{opacity:1}}</style>`;
const PAPER = '<style>.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}</style>';

/** Draws `marks` on the sheet, then lifts them off as dark-ink paths for a pastel underneath. */
export function onAccent(s: Sheet, marks: () => void): string {
	const [ink, hatch] = [s.ink.length, s.hatch.length];
	marks();
	const out = `<path class="oah" d="${s.hatch.slice(hatch)}"/><path class="oa" d="${s.ink.slice(ink)}"/>`;
	s.ink = s.ink.slice(0, ink);
	s.hatch = s.hatch.slice(0, hatch);
	return out;
}

/** The finished drawing: paper under `shapes`, the sheet's washes and ink, then dark-ink `marks` on its pastels. */
export function finish(s: Sheet, box: string, shapes: P[][] = [], marks = ''): string {
	const fill = shapes.length ? `<path class="p" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, box)
		.replace('<style>', PAPER + ON_ACCENT + '<style>')
		.replace('</style>', `</style>${fill}`)
		.replace('</svg>', `${marks}</svg>`);
}
