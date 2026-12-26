// The toaster for the Events form sample, drawn front-on: its body, the lever that springs up, a slice of toast, and the steam off it.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const CRUST = '#d49a5a';
const CRUMB = '#f2cf8c';
const PAPER = '<style>.p{fill:oklch(.914 .033 79)}.d{fill:#2d2a24;opacity:.9}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.d{fill:#000;opacity:.6}}</style>';
const filled = (s: Sheet, box: string, shapes: P[][], dark: P[][] = []) => {
	const fill = `<path class="p" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
	const deep = dark.length ? `<path class="d" d="${dark.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, box).replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}${deep}`);
};
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The toaster in its own units, every horizontal level: long slot rims on top (18..74 and 86..142, y 23..28),
// the name plate (30..130, 44..80), the dial at (80, 92), the lever's groove on the right (143..149, 40..98).
// The body is filled so a slice sitting down in it is hidden.
function toaster(): string {
	const s = sheet(8121);
	const body: P[] = [...arc(28, 48, 20, 20, 180, 270, 8), ...arc(132, 48, 20, 20, 270, 360, 8), [152, 104], [8, 104]];
	const plinth = roundRect(4, 104, 156, 112, 3);
	const rims = [roundRect(18, 23, 74, 28, 1.5), roundRect(86, 23, 142, 28, 1.5)];
	const plate = roundRect(30, 44, 130, 80, 5);
	shade(s, [[6, 116], [158, 116], [160, 121], [4, 121]], -0.9, 2);
	// Shade down the right side, two highlights down the left.
	shade(s, [[144, 34], [151, 46], [151, 103], [144, 103]], -0.9, 1.7);
	draw(s, [[16, 44], [16, 96]], 0.8);
	draw(s, [[20, 40], [20, 56]], 0.6);
	loop(s, body, 2.3);
	for (const rim of rims) loop(s, rim, 1.4);
	// The plinth and its feet.
	shade(s, [[4, 109], [156, 109], [156, 112], [4, 112]], -0.9, 1.3);
	loop(s, plinth, 1.8);
	for (const x of [20, 126]) loop(s, roundRect(x, 112, x + 14, 117, 2), 1.3);
	// The name plate, with four rivets.
	dab(s, plate, PINK);
	loop(s, plate, 1.5);
	for (const [x, y] of [[34.5, 48.5], [125.5, 48.5], [34.5, 75.5], [125.5, 75.5]] as P[]) dot(s, x, y, 0.9);
	// The browning dial, centred below the plate, with its marks.
	loop(s, ellipse(80, 92, 6, 6, 18), 1.4);
	draw(s, [[80, 92], [80, 87]], 1.2);
	for (const a of [200, 240, 270, 300, 340]) {
		const r = (a * Math.PI) / 180;
		draw(s, [[80 + Math.cos(r) * 8.5, 92 + Math.sin(r) * 8.5], [80 + Math.cos(r) * 10.5, 92 + Math.sin(r) * 10.5]], 0.8);
	}
	// The lever's groove on the right.
	loop(s, roundRect(143, 40, 149, 98, 3), 1.2);
	return filled(s, '0 0 160 122', [body, plinth, ...rims], [roundRect(20, 24, 72, 27, 1), roundRect(88, 24, 140, 27, 1)]);
}

// The lever knob, seen front-on, sticking out of the groove.
function lever(): string {
	const s = sheet(8211);
	const knob = roundRect(2, 3, 24, 13, 4);
	dab(s, knob, YELLOW);
	shade(s, box(2, 10, 24, 13), -0.9, 1.2);
	loop(s, knob, 1.6);
	return filled(s, '0 0 26 16', [knob]);
}

// A wide slice standing straight up, with room across the middle for a burnt-in name:
// the crown of a loaf, golden crumb inside a darker crust.
function toast(): string {
	const s = sheet(8321);
	const slice: P[] = [[4, 60], [4, 22], ...arc(14, 16, 10, 9, 160, 270, 8), ...arc(30, 11, 16, 8, 220, 320, 8), ...arc(46, 16, 10, 9, 270, 380, 8), [56, 22], [56, 60]];
	const crumb: P[] = slice.map(([x, y]) => [30 + (x - 30) * 0.84, 36 + (y - 36) * 0.84]);
	dab(s, slice, CRUST);
	dab(s, crumb, CRUMB);
	loop(s, slice, 1.6);
	draw(s, crumb.slice(0, -1), 0.6);
	for (const [x, y] of [[14, 22], [30, 18], [44, 23], [13, 52], [27, 55], [43, 51]] as P[]) draw(s, [[x, y], [x + 1.6, y]], 0.7);
	shade(s, [[50, 24], [55, 24], [55, 59], [50, 59]], -0.9, 1.8);
	return filled(s, '0 0 60 62', [slice]);
}

function steam(): string {
	const s = sheet(8401);
	for (const [x, lean] of [[10, 1], [24, -1], [38, 1]] as P[]) {
		const wisp: P[] = Array.from({ length: 13 }, (_, i) => [x + Math.sin(i * 0.8) * 3 * lean, 40 - i * 3]);
		draw(s, wisp, 0.9);
	}
	return svg(s, '0 0 48 44');
}

write('events-form-toaster', toaster());
write('events-form-toaster-lever', lever());
write('events-form-toaster-toast', toast());
write('events-form-toaster-steam', steam());
