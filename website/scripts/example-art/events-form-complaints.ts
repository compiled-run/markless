// The complaints box for the Events form sample: a wooden box with a slot, a glass front to see the pile, a padlock, and one folded slip.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';

const PAPER = '<style>.p{fill:oklch(.914 .033 79)}.d{fill:#2d2a24;opacity:.85}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}.d{fill:#000;opacity:.55}}</style>';
const filled = (s: Sheet, box: string, shapes: P[][], dark: P[][] = []) => {
	const fill = `<path class="p" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`;
	const deep = dark.length ? `<path class="d" d="${dark.map((pts) => pathOf(pts, true)).join('')}"/>` : '';
	return svg(s, box).replace('<style>', PAPER + '<style>').replace('</style>', `</style>${fill}${deep}`);
};

// The box in its own units: a plaque (36..124, 24..44) for the page's title, a glass front (20..140, 56..150)
// the slips pile up behind, and the slot in the lid at y 12.
function complaintBox(): string {
	const s = sheet(9601);
	const lid: P[] = [[4, 6], [156, 6], [160, 18], [0, 18]];
	const front = roundRect(8, 18, 152, 162, 3);
	const glass = roundRect(20, 54, 140, 150, 3);
	const plaque = roundRect(36, 24, 124, 46, 3);
	shade(s, [[10, 162], [156, 162], [160, 170], [6, 170]], -0.9, 2);
	// The planks, with grain and nail heads.
	shade(s, [[138, 19], [151, 19], [151, 161], [140, 161]], -0.9, 1.6);
	loop(s, front, 2.3);
	for (const y of [50, 154]) draw(s, [[9, y], [151, y]], 1);
	for (const [x, y] of [[13, 23], [147, 23], [13, 157], [147, 157]] as P[]) dot(s, x, y, 1.1);
	draw(s, arc(14, 100, 3, 20, 270, 450, 10), 0.6);
	draw(s, arc(146, 96, 3, 14, 90, 270, 8), 0.6);
	// The lid and its slot.
	shade(s, [[120, 7], [155, 7], [158, 17], [124, 17]], -0.9, 1.6);
	loop(s, lid, 2);
	loop(s, roundRect(46, 9, 114, 14, 2), 1.4);
	// The plaque.
	dab(s, plaque, YELLOW);
	loop(s, plaque, 1.4);
	for (const x of [41, 119]) dot(s, x, 35, 1);
	// The glass front: frame and two glints.
	loop(s, glass, 1.8);
	draw(s, [[30, 64], [44, 58]], 0.9);
	draw(s, [[30, 72], [54, 60]], 0.7);
	draw(s, [[122, 142], [134, 134]], 0.8);
	return filled(s, '0 0 162 176', [front, glass, lid], [roundRect(48, 10.5, 112, 12.5, 1)]);
}

// The padlock that hangs off the side: nobody has the key.
function padlock(): string {
	const s = sheet(9701);
	const shackle = arc(14, 14, 8, 10, 180, 360, 14);
	const body = roundRect(2, 14, 26, 34, 3);
	draw(s, shackle, 2.2);
	dab(s, body, PINK);
	shade(s, [[19, 15], [25, 15], [25, 33], [19, 33]], -0.9, 1.4);
	loop(s, body, 1.7);
	dot(s, 14, 22, 1.6);
	draw(s, [[14, 23], [14, 28]], 1.3);
	return filled(s, '0 0 28 36', [body]);
}

// One complaint slip, long and thin to hold a line of text: wobbly edges and a dog-eared corner.
function slip(): string {
	const s = sheet(9801);
	const paper: P[] = [[2, 3], [90, 1.8], [176, 2.5], [178, 15], [172, 22], [92, 23], [3, 23.5]];
	shade(s, [[166, 3], [176, 3], [177, 15], [166, 18]], -0.9, 1.8);
	loop(s, paper, 1.2);
	draw(s, [[178, 15], [172, 15.5], [172, 22]], 0.9);
	return filled(s, '0 0 180 26', [paper]);
}

write('events-form-box', complaintBox());
write('events-form-padlock', padlock());
write('events-form-slip', slip());
