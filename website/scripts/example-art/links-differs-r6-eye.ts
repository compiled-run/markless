// The eye test for the Links "a click changes only what differs" round: the lens machine seen from the patient's chair, its dial, the three charts on the far wall and the card holder.
// Run from website/: node --experimental-strip-types scripts/example-art/links-differs-r6-eye.ts
import { PINK, arc, dab, dot, draw, loop, shade, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, frames, part } from './shared-kit.ts';
import { letter, widthOf } from './elements-label-kit.ts';

const fill = (s: Sheet, pts: P[], colour: string, w = 1.1) => {
	dab(s, pts, colour);
	loop(s, pts, w);
};

const STEEL = '#bfd0c8';
const BEZEL = '#8fa39b';
const CREAM = '#f4ecd6';
const WALL = '#e8dcc0';
const CARD = '#fbf8ef';
const WOOD = '#c48f5c';
const DARK = '#2d2a24';
const BRASS = '#e3b85c';

/** A pastel with a round hole cut out of it, washed as one shape. */
const holed = (s: Sheet, outer: P[], hole: P[], colour: string) => {
	s.wash += `<path fill="${colour}" fill-rule="evenodd" opacity=".85" d="${wash(outer, s.seed++, 1.5, 2)}${wash(hole, s.seed++, -2.5, 0.6)}"/>`;
};


// The machine, 200 x 172, from the patient's side: the open eyepiece's round window, the other eyepiece shut, the forehead rest, the readout's little window and the dial's index mark.
const W: P = [96, 74];
const R = 46;
write(
	'links-differs-eye-machine',
	frames(51001, 200, 172, 1, (s) =>
		// The arm it hangs from, then the machine 22 units down.
		part(s, () => {
			fill(s, box(84, -4, 100, 16), BEZEL, 1.2);
			fill(s, roundRect(78, 12, 106, 22, 3), BEZEL, 1.2);
			loop(s, ellipse(92, 6, 2.4, 2.4, 10), 0.8);
			shade(s, box(94, 0, 99, 14), -0.9, 2.4);
		}) +
		`<g transform="translate(0 22)">` +
		part(s, () => {
			const body: P[] = [
				[-12, 12], [134, 12], ...arc(134, 30, 18, 18, 270, 360, 6), [152, 128], ...arc(134, 128, 18, 18, 0, 90, 6),
				[46, 146], [42, 136], [34, 126], [24, 126], [16, 136], [12, 146], [-12, 146],
			];
			holed(s, body, ellipse(W[0], W[1], R, R, 48), STEEL);
			loop(s, body, 1.4);
			shade(s, [[-12, 112], [10, 112], [10, 146], [-12, 146]], -0.9, 3);
			// The bezel round the open window, engraved every ten degrees.
			holed(s, ellipse(W[0], W[1], R + 7, R + 7, 52), ellipse(W[0], W[1], R, R, 48), BEZEL);
			loop(s, ellipse(W[0], W[1], R + 7, R + 7, 52), 1.3);
			loop(s, ellipse(W[0], W[1], R, R, 48), 1.8);
			for (let a = 0; a < 360; a += 10) {
				const [c, n] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
				const long = a % 30 === 0 ? 3.4 : 1.8;
				draw(s, [[W[0] + c * (R + 1.6), W[1] + n * (R + 1.6)], [W[0] + c * (R + 1.6 + long), W[1] + n * (R + 1.6 + long)]], 0.6);
			}
			// The other eyepiece, further off and shut.
			const [ox, oy, or] = [-8, 70, 30];
			fill(s, ellipse(ox, oy, or + 5, or + 5, 40), BEZEL, 1.2);
			fill(s, ellipse(ox, oy, or, or, 40), DARK, 1.2);
			draw(s, arc(ox, oy, or - 6, or - 6, 300, 340, 6), 0.8);
			// The forehead rest on its two posts.
			fill(s, box(46, 6, 52, 13), BEZEL, 0.9);
			fill(s, box(120, 6, 126, 13), BEZEL, 0.9);
			fill(s, roundRect(30, -2, 142, 7, 3), CREAM, 1.2);
			// Screws at the corners.
			for (const [sx, sy] of [[20, 22], [140, 22], [140, 136], [60, 138]] as const) {
				loop(s, ellipse(sx, sy, 2, 2, 10), 0.7);
				draw(s, [[sx - 1.4, sy + 0.6], [sx + 1.4, sy - 0.6]], 0.6);
			}
			// The readout's window, and the index mark over the dial.
			fill(s, roundRect(102, 126, 130, 141, 2), CREAM, 1.2);
			fill(s, [[148, 96], [156, 96], [152, 101]], DARK, 0.8);
		}) +
		`</g>`,
	),
);

// The dial, 44 x 44: a pink knurled wheel with a white index line on its face.
write(
	'links-differs-eye-dial',
	frames(52001, 44, 44, 1, (s) =>
		part(s, () => {
			const rim: P[] = [];
			for (let i = 0; i < 96; i++) {
				const a = (i / 96) * Math.PI * 2;
				const r = i % 4 < 2 ? 21 : 19.6;
				rim.push([22 + Math.cos(a) * r, 22 + Math.sin(a) * r]);
			}
			fill(s, rim, PINK, 1.3);
			fill(s, ellipse(22, 22, 14, 14, 36), '#f9c6d8', 1.1);
			shade(s, arc(22, 22, 13, 13, 20, 160, 10), -0.9, 2.4);
			fill(s, roundRect(20.4, 4, 23.6, 15, 1.4), CARD, 0.9);
			fill(s, ellipse(22, 22, 4, 4, 14), PINK, 1);
			dot(s, 22, 22, 1);
		}),
	),
);

// The far wall through the window, 100 x 100 a chart: the wall, the card pinned on it and what is printed on the card.
// Print is drawn large and scaled down, so the smallest line keeps a clean pen.
type Print = (s: Sheet, x: number) => string;

const scaled = (s: Sheet, x: number, y: number, k: number, marks: () => void) => `<g transform="translate(${x} ${y}) scale(${k})">${part(s, marks)}</g>`;

/** A line of capitals centred on x with its top at y, `size` tall. */
const row = (s: Sheet, text: string, x: number, y: number, size: number) =>
	scaled(s, x - (widthOf(text, 2) * size) / 32, y, size / 16, () => letter(s, text, 0, 0, 2, 2.6));

const cat = (s: Sheet) => {
	loop(s, ellipse(0, 0, 9, 8, 24), 1.4);
	draw(s, [[-8, -3], [-7, -12], [-2.5, -7.6]], 1.4);
	draw(s, [[8, -3], [7, -12], [2.5, -7.6]], 1.4);
	dot(s, -3.4, -1.5, 1.1);
	dot(s, 3.4, -1.5, 1.1);
	draw(s, [[-1.2, 1.6], [0, 2.6], [1.2, 1.6]], 0.9);
	for (const side of [-1, 1]) for (const dy of [2.4, 4]) draw(s, [[side * 3, dy], [side * 11, dy - 1]], 0.5);
};
const fish = (s: Sheet) => {
	loop(s, ellipse(0, 0, 7, 4, 20), 1.3);
	loop(s, [[6, 0], [11, -4], [11, 4]], 1.3);
	dot(s, -3.6, -1, 1);
};
const duck = (s: Sheet) => {
	loop(s, [...arc(0, 2, 8, 4.6, 0, 180, 12), [-8, 2], [-6, -1], [4, -1], [8, -3]], 1.3);
	loop(s, ellipse(-4, -5, 3.4, 3.4, 14), 1.3);
	draw(s, [[-7.2, -5.4], [-10, -4.6], [-7.2, -3.8]], 1.1);
	dot(s, -4.4, -6, 0.7);
};
const snail = (s: Sheet) => {
	const turns: P[] = [];
	for (let i = 0; i < 40; i++) {
		const a = (i / 40) * Math.PI * 4;
		const r = 5 - (i / 40) * 4.2;
		turns.push([Math.cos(a) * r, -1 + Math.sin(a) * r]);
	}
	draw(s, turns, 1.2);
	draw(s, [[-6, 4], [8, 4], [9, -1]], 1.2);
	draw(s, [[9, -1], [10, -5]], 0.8);
};
const mouse = (s: Sheet) => {
	loop(s, [[-7, 3], ...arc(0, 3, 7, 6, 180, 360, 10), [7, 3]], 1.2);
	loop(s, ellipse(-3, -3, 2.2, 2.2, 10), 1);
	draw(s, [[7, 3], [10, 1], [11, 4]], 0.8);
	dot(s, -5, 0.5, 0.7);
};
const elephant = (s: Sheet) => {
	loop(s, ellipse(2, 0, 7, 5, 18), 1.2);
	loop(s, ellipse(-5, -2, 3.6, 3.6, 12), 1.2);
	draw(s, [[-8, -1], [-9.4, 4], [-8, 6]], 1.2);
	for (const lx of [-2, 1, 4, 7]) draw(s, [[lx, 4], [lx, 7.6]], 1.2);
	dot(s, -5.6, -3, 0.7);
};

const PRINTS: Print[] = [
	// Letters, smaller each line; the last line answers back.
	(s, x) => {
		const rows: [string, number, number][] = [['E', 19, 13], ['FP', 11, 37], ['TOZ', 7.6, 52], ['LPED', 5.4, 63.5], ['PECFD', 4, 72], ['NICE SQUINT', 2.9, 80.5]];
		return rows.map(([text, size, y]) => row(s, text, x + 50, y, size)).join('');
	},
	// Animals, smaller each line, the elephant last.
	(s, x) =>
		scaled(s, x + 50, 26, 1.25, () => cat(s)) +
		scaled(s, x + 40, 47, 0.62, () => fish(s)) +
		scaled(s, x + 61, 48, 0.62, () => duck(s)) +
		scaled(s, x + 37, 62, 0.42, () => snail(s)) +
		scaled(s, x + 51, 62, 0.42, () => mouse(s)) +
		scaled(s, x + 64, 62, 0.42, () => fish(s)) +
		scaled(s, x + 50, 72.5, 0.4, () => elephant(s)) +
		row(s, 'ACTUAL SIZE', x + 50, 80.5, 2.4),
	// The small print.
	(s, x) => {
		const terms = ['BY READING THIS', 'YOU AGREE TO BUY', 'THE GOLD FRAMES,', 'THE CASE AND', 'THE CLOTH TOO.'];
		let out = row(s, 'SMALL PRINT', x + 50, 13, 5) + terms.map((text, i) => row(s, text, x + 50, 26 + i * 5.2, 3)).join('');
		out += part(s, () => {
			draw(s, [[x + 30, 21], [x + 70, 21]], 0.5);
			for (let i = 0; i < 6; i++) {
				const y = 55 + i * 2.6;
				const end = i === 5 ? 54 : 71;
				for (let wx = x + 29; wx < x + end; wx += 3.4) draw(s, [[wx, y], [wx + 2.4, y]], 0.3);
			}
			draw(s, [[x + 37, 81], [x + 66, 81]], 0.5);
		});
		return out + row(s, 'X', x + 34, 76.5, 4.4);
	},
];

write(
	'links-differs-eye-charts',
	frames(53001, 100, 100, PRINTS.length, (s, x, i) =>
		part(s, () => {
			dab(s, box(x - 4, -4, x + 104, 104), WALL);
			for (let k = 0; k < 4; k++) draw(s, [[x, 92 + k * 3], [x + 100, 92 + k * 3]], 0.3);
			fill(s, roundRect(x + 24, 8, x + 76, 90, 1.5), CARD, 1);
			shade(s, box(x + 76, 12, x + 80, 92), -0.9, 2.6);
			fill(s, ellipse(x + 50, 5.6, 2, 2, 10), BRASS, 0.7);
		}) + PRINTS[i]!(s, x),
	),
);

// The card's print alone, for the double the reader sees through a wrong lens.
write('links-differs-eye-print', frames(53001, 100, 100, PRINTS.length, (s, x, i) => PRINTS[i]!(s, x)));

// The card holder, 36 x 140: a board on a pole with a foot, and a hook for each of three cards.
write(
	'links-differs-eye-holder',
	frames(54001, 36, 140, 1, (s) =>
		part(s, () => {
			fill(s, box(16, 86, 20, 134), BEZEL, 1);
			fill(s, roundRect(4, 132, 32, 139, 2.5), BEZEL, 1.1);
			fill(s, roundRect(1, 2, 35, 90, 2), WOOD, 1.3);
			shade(s, box(28, 6, 33, 86), -0.9, 2.6);
			for (const hy of [7, 35, 63]) {
				fill(s, ellipse(18, hy, 1.6, 1.6, 10), BRASS, 0.7);
			}
		}),
	),
);

// The cards on the holder, 30 x 24 each: a tiny copy of the chart on it, a punched hole to hang it by.
const ICONS: Print[] = [
	(s, x) => row(s, 'E', x + 15, 5, 8),
	(s, x) => scaled(s, x + 15, 11, 0.55, () => cat(s)),
	(s, x) =>
		part(s, () => {
			for (let i = 0; i < 4; i++) draw(s, [[x + 8, 6 + i * 2.4], [x + (i === 3 ? 17 : 22), 6 + i * 2.4]], 0.5);
		}),
];
write(
	'links-differs-eye-cards',
	frames(55001, 30, 24, ICONS.length, (s, x, i) =>
		part(s, () => {
			fill(s, roundRect(x + 1, 1, x + 29, 23, 1.5), CARD, 1.1);
			loop(s, ellipse(x + 15, 2.8, 1, 1, 8), 0.5);
		}) + ICONS[i]!(s, x),
	),
);
