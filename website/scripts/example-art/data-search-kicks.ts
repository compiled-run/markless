// The sneaker customiser for the Page data "search in the address" round: the shoe's ink lines (160 x 90), one mask per part the reader paints (same box), the workbench behind it (160 x 150), and six paint pots (24 x 28 each).
// Run from website/: node --experimental-strip-types scripts/example-art/data-search-kicks.ts
import { writeFileSync } from 'node:fs';
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, frames, part } from './shared-kit.ts';

const W = 160;
const H = 90;

// The parts, in the order they stack: each later part sits over the body.
export const PARTS: Record<string, P[]> = {
	body: [[18, 70], [20, 42], [30, 33], [52, 28], [70, 27], [94, 34], [122, 45], [146, 54], [152, 63], [150, 70]],
	sole: [[12, 69], [152, 69], [156, 75], [150, 82], [18, 82], [10, 76]],
	heel: [[18, 70], [20, 42], [30, 33], [38, 33], [42, 50], [40, 70]],
	toe: [[124, 46], [146, 54], [152, 63], [150, 70], [120, 70], [114, 58]],
	stripe: [[50, 64], [68, 46], [78, 52], [96, 38], [104, 44], [82, 62], [72, 56], [58, 68]],
	laces: [[66, 28], [94, 34], [112, 41], [106, 47], [90, 41], [70, 35]],
};

const kick = sheet(73101);
const lines = part(kick, () => {
	for (const shape of Object.values(PARTS)) loop(kick, shape, 1.3);
	draw(kick, [[30, 33], [40, 30], [58, 30], [66, 28]], 1.6);
	draw(kick, arc(48, 31, 14, 4, 0, 180, 10), 1.1);
	for (const [x, y] of [[74, 31], [84, 34], [94, 37], [104, 41]] as P[]) {
		draw(kick, [[x - 3, y - 3], [x + 4, y + 3]], 1);
		draw(kick, [[x - 3, y + 3], [x + 4, y - 3]], 1);
		loop(kick, ellipse(x - 4, y + 4, 1, 1, 8), 0.6);
	}
	draw(kick, [[16, 76], [152, 76]], 0.6);
	for (let x = 22; x < 150; x += 8) draw(kick, [[x, 77], [x + 3, 81]], 0.5);
	draw(kick, [[24, 50], [34, 48]], 0.6);
	draw(kick, [[128, 58], [146, 60]], 0.5);
	draw(kick, [[118, 52], [120, 66]], 0.5);
	draw(kick, [[66, 27], [64, 18], [70, 16], [74, 26]], 1.1);
	shade(kick, [[20, 44], [28, 36], [30, 66], [20, 68]], -0.9, 2.4);
});
write('data-search-kick', finish(kick, `0 0 ${W} ${H}`, [], lines));

const mask = (shape: P[]) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><path fill="#000" d="${pathOf(shape, true)}"/></svg>`;
for (const [name, shape] of Object.entries(PARTS))
	writeFileSync(new URL(`../../public/examples/ink/data-search-kick-${name}.svg`, import.meta.url), mask(shape));

const bench = sheet(73201);
let marks = '';
marks += part(bench, () => {
	const top: P[] = [[0, 116], [160, 116], [160, 128], [0, 128]];
	dab(bench, top, '#d8b98c');
	loop(bench, top, 1.4);
	for (let x = 8; x < 160; x += 22) draw(bench, [[x, 118], [x + 10, 118.4]], 0.5);
	const lid = roundRect(108, 126, 156, 148, 2);
	dab(bench, lid, '#f2c38b');
	loop(bench, lid, 1.2);
	draw(bench, [[112, 134], [152, 134]], 0.6);
	const tissue: P[] = [[110, 126], [118, 120], [128, 124], [138, 119], [150, 125], [154, 126]];
	dab(bench, [...tissue, [154, 128], [110, 128]], '#f6efdf');
	draw(bench, tissue, 0.8);
});
draw(bench, [[0, 128], [160, 128.3]], 1);
shade(bench, box(0, 128.5, 106, 150), -0.4, 3.6);
// A pegboard on the wall, with brushes and a lace hanging from it.
loop(bench, roundRect(4, 12, 156, 114, 2), 1.1);
for (let y = 18; y < 112; y += 8) for (let x = 10; x < 154; x += 8) dot(bench, x, y, 0.5);
marks += part(bench, () => {
	for (const [x, c] of [[16, '#f7a8c4'], [26, '#8fc3ea']] as const) {
		draw(bench, [[x, 18], [x, 62]], 1.4);
		const tip: P[] = [[x - 3, 62], [x + 3, 62], [x + 2, 72], [x, 76], [x - 2, 72]];
		dab(bench, tip, c);
		loop(bench, tip, 1);
	}
	draw(bench, [[140, 18], [136, 34], [144, 50], [138, 68], [146, 80]], 1.2);
	dab(bench, box(144, 78, 148, 84), '#ffd84d');
});
marks += part(bench, () => {
	const lamp: P[] = [[60, 0], [64, 6], [96, 6], [100, 0]];
	dab(bench, lamp, '#ffd84d');
	loop(bench, lamp, 1.1);
	dot(bench, 80, 8, 1.2);
});
write('data-search-bench', finish(bench, '0 0 160 150', [], marks));

const PAINT = ['#f6efdf', '#f7a8c4', '#a8dcc0', '#8fc3ea', '#ffd84d', '#4a4752'];
write(
	'data-search-pots',
	frames(73301, 24, 28, PAINT.length, (s, x, i) =>
		part(s, () => {
			const pot: P[] = [[x + 4, 10], [x + 20, 10], [x + 19, 26], [x + 5, 26]];
			dab(s, pot, '#cfd6de');
			loop(s, pot, 1.1);
			const paint = ellipse(x + 12, 10, 8, 3, 16);
			dab(s, paint, PAINT[i]!);
			loop(s, paint, 1);
			const drip: P[] = [[x + 8, 11], [x + 10, 11], [x + 10, 17], [x + 9, 18], [x + 8, 17]];
			dab(s, drip, PAINT[i]!);
			loop(s, drip, 0.7);
			draw(s, [[x + 5, 15], [x + 19, 15]], 0.6);
			shade(s, [[x + 14, 16], [x + 19, 16], [x + 19, 25], [x + 15, 25]], -0.9, 1.8);
		}),
	),
);
