// The spirograph for the attach inputs sample: a sheet pinned to the board with the toothed ring on it, and the small gears the buttons show.
import { arc, dot, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const PAPER = '<style>.p{fill:oklch(.914 .033 79)}.q{fill:oklch(.96 .02 85)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.q{fill:oklch(.27 .012 90)}}</style>';
const filled = (s: Sheet, box: string, sheetOf: P[], band: P[], hole: P[]) =>
	svg(s, box)
		.replace('<style>', PAPER + '<style>')
		.replace('</style>', `</style><path class="q" d="${pathOf(sheetOf, true)}"/><path class="p" fill-rule="evenodd" d="${pathOf(band, true)}${pathOf(hole, true)}"/>`);

// A ring of teeth: points alternating between two radii.
function teeth(cx: number, cy: number, inner: number, outer: number, count: number): P[] {
	const pts: P[] = [];
	for (let i = 0; i < count; i++)
		for (const [k, r] of [[0, inner], [0.2, outer], [0.5, outer], [0.7, inner]] as P[]) {
			const a = ((i + k) / count) * Math.PI * 2;
			pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
		}
	return pts;
}

// 200 x 200, front on. The ring's teeth face inwards at radius 76; the canvas covers the whole drawing.
function board(): string {
	const s = sheet(4301);
	const paperOf = roundRect(8, 8, 192, 192, 3);
	loop(s, paperOf, 1.6);
	shade(s, [[12, 192], [192, 190], [195, 196], [14, 197]], -0.9, 1.8);
	shade(s, [[188, 12], [192, 12], [192, 188], [188, 188]], -0.9, 1.4);
	for (const [x, y] of [[18, 18], [182, 18], [18, 182], [182, 182]] as P[]) {
		loop(s, ellipse(x, y, 4, 4, 12), 1.3);
		dot(s, x - 1, y - 1, 1);
	}
	// The fixed ring: a broad band, teeth on its inside edge.
	const rim = ellipse(100, 100, 88, 88, 90);
	loop(s, rim, 1.8);
	loop(s, teeth(100, 100, 76, 79.5, 96), 1);
	shade(s, arc(100, 100, 88, 88, -30, 120, 24).concat(arc(100, 100, 81, 81, 120, -30, 24)), -0.9, 2);
	return filled(s, '0 0 200 200', paperOf, rim, teeth(100, 100, 76, 79.5, 96));
}

// The button's gear: a toothed disc with its pen holes.
function gear(count: number, seed: number): string {
	const s = sheet(seed);
	const r = 16;
	const disc = teeth(20, 20, r - 2.4, r, count);
	loop(s, disc, 1.2);
	shade(s, arc(20, 20, r - 3, r - 3, -20, 110, 14).concat([[20, 20]]), -0.9, 2.2);
	for (const k of [0.35, 0.65]) loop(s, ellipse(20 + (r - 3) * k, 20 - 2, 1.6, 1.6, 8), 0.7);
	dot(s, 20, 20, 1.2);
	return svg(s, '0 0 40 40');
}

write('events-attach-spiro-board', board());
write('events-attach-spiro-gear', gear(24, 4351));
