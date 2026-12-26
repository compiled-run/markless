// The record player for the Events "pass your own values" sample: the deck, the record, its arm, one label and one sleeve per record.
import { arc, dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';

const PAPER = '.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}';
const backed = (s: Sheet, shapes: P[][], box: string) =>
	svg(s, box)
		.replace('<style>', `<style>${PAPER}`)
		.replace('</style>', `</style><path class="p" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`);
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// Deck units: platter centre (84, 74), arm pivot (170, 30).
function deck(): string {
	const s = sheet(1301);
	shade(s, [[8, 146], [196, 146], [200, 154], [12, 154]], -0.9, 2.2);
	const lid = roundRect(4, 4, 196, 138, 6);
	loop(s, lid, 2.3);
	draw(s, [[6, 138], [8, 146], [192, 146], [195, 138]], 2);
	shade(s, [[8, 139], [193, 139], [191, 145], [9, 145]], -0.9, 1.6);
	shade(s, [[8, 139], [193, 139], [191, 145], [9, 145]], 0.6, 2.2);
	for (const [y, from, to] of [[18, 150, 186], [40, 182, 192], [96, 164, 190], [122, 150, 176], [128, 14, 40], [12, 20, 52]] as const)
		draw(s, [[from, y], [(from + to) / 2, y - 1], [to, y + 0.5]], 0.55);

	// The platter's rim shows past the record, with its shadow.
	shade(s, arc(86, 77, 66, 66, -20, 120, 20).concat(arc(84, 74, 63, 63, 120, -20, 20)), -0.9, 1.7);
	loop(s, ellipse(84, 74, 64, 64, 48), 2);
	draw(s, arc(84, 74, 61, 61, 200, 330, 16), 0.7);

	// The arm's base and rest.
	loop(s, ellipse(170, 30, 11, 11, 24), 1.8);
	loop(s, ellipse(170, 30, 5, 5, 14), 1.1);
	shade(s, arc(170, 30, 11, 11, -20, 120, 10).concat(arc(170, 30, 6, 6, 120, -20, 10)), -0.9, 1.4);
	loop(s, roundRect(170, 108, 180, 118, 2), 1.3);
	draw(s, [[175, 108], [175, 102]], 1.2);

	// Speed knob and a light.
	loop(s, ellipse(36, 126, 5.5, 5.5, 16), 1.3);
	draw(s, [[36, 121.5], [36, 125]], 1.1);
	loop(s, ellipse(20, 126, 2.6, 2.6, 10), 1);
	return backed(s, [lid], '0 0 200 156');
}

function record(): string {
	const s = sheet(1321);
	const disc = ellipse(60, 60, 58, 58, 60);
	for (let r = 22; r < 56; r += 1.5) {
		const from = (r * 47) % 360;
		draw(s, arc(60, 60, r, r, from, from + 300, Math.round(r * 1.2)), r > 54 ? 0.9 : 0.4);
	}
	for (const r of [31, 43]) draw(s, arc(60, 60, r, r, 0, 360, 40), 0.9);
	loop(s, disc, 1.9);
	draw(s, arc(60, 60, 45, 45, 300, 340, 6), 1.6);
	draw(s, arc(60, 60, 34, 34, 120, 150, 6), 1.4);
	return backed(s, [disc], '0 0 120 120');
}

function label(colour: string | null, seed: number, mark: (s: Sheet) => void): string {
	const s = sheet(seed);
	if (colour) dab(s, ellipse(20, 20, 17, 17, 24), colour);
	else s.wash += `<path class="p" d="${pathOf(ellipse(20, 20, 18, 18, 28), true)}"/>`;
	loop(s, ellipse(20, 20, 18, 18, 28), 1.2);
	draw(s, [[10, 13], [30, 13]], 0.7);
	draw(s, [[12, 28], [28, 28]], 0.7);
	mark(s);
	loop(s, ellipse(20, 20, 1.8, 1.8, 10), 1.1);
	return svg(s, '0 0 40 40');
}

function arm(): string {
	const s = sheet(1341);
	const tube: P[] = [[20, 4], [20.5, 40], [19, 80], [15, 104]];
	loop(s, roundRect(15, -4, 25, 6, 2.5), 1.4);
	shade(s, box(16, -3, 24, 5), -0.9, 1.4);
	draw(s, tube, 2.2);
	draw(s, tube.map(([x, y]) => [x + 1.8, y] as P), 0.7);
	const head: P[] = [[10, 101], [18, 101], [19, 116], [9, 117]];
	loop(s, head, 1.5);
	shade(s, head, -0.9, 1.4);
	draw(s, [[18, 106], [24, 104]], 1.2);
	dot(s, 14, 118, 1.2);
	return svg(s, '0 -10 40 132');
}

function sleeve(seed: number, picture: (s: Sheet) => void): string {
	const s = sheet(seed);
	const edge = roundRect(2, 2, 58, 58, 1.5);
	shade(s, [[58, 4], [61, 6], [61, 61], [5, 61], [4, 58], [58, 58]], -0.9, 1.4);
	picture(s);
	const sticker = roundRect(4, 4, 23, 15, 1);
	s.wash += `<path class="p" d="${pathOf(sticker, true)}"/>`;
	loop(s, sticker, 0.9);
	loop(s, edge, 1.7);
	draw(s, arc(58, 30, 3, 9, 100, 260, 8), 0.8);
	return backed(s, [edge], '0 0 63 63');
}

const SUN = '#f3c34f';
const SEA = '#86bcd3';
const NIGHT = '#a596d6';
const HEART = '#ef9d83';

write('events-pass-deck', deck());
write('events-pass-record', record());
write('events-pass-arm', arm());

write('events-pass-label', label(null, 1350, () => {}).replace('<style>', `<style>${PAPER}`));
write('events-pass-label-a1', label(SUN, 1351, (s) => draw(s, arc(20, 21, 5, 4, 180, 360, 8), 0.9)));
write('events-pass-label-a2', label(SEA, 1352, (s) => draw(s, [[13, 22], [16, 20], [19, 22], [22, 20], [25, 22], [27, 20.5]], 0.9)));
write('events-pass-label-b1', label(NIGHT, 1353, (s) => draw(s, arc(21, 20, 4, 4, 60, 300, 8), 0.9)));
write('events-pass-label-b2', label(HEART, 1354, (s) => draw(s, [[20, 24], [15, 19], [17, 16], [20, 18], [23, 16], [25, 19], [20, 24]], 0.9)));

write(
	'events-pass-sleeve-a1',
	sleeve(1361, (s) => {
		dab(s, ellipse(30, 34, 11, 11, 18), SUN);
		loop(s, ellipse(30, 34, 9, 9, 20), 1.3);
		for (let a = 0; a < 360; a += 40) {
			const r = (a * Math.PI) / 180;
			draw(s, [[30 + Math.cos(r) * 12, 34 + Math.sin(r) * 12], [30 + Math.cos(r) * 17, 34 + Math.sin(r) * 17]], 1);
		}
		draw(s, [[6, 48], [54, 47]], 1);
	}),
);
write(
	'events-pass-sleeve-a2',
	sleeve(1362, (s) => {
		const wave = (y: number): P[] => Array.from({ length: 13 }, (_, i) => [6 + i * 4, y + (i % 2 ? -2.5 : 1.5)] as P);
		dab(s, [[6, 32], [54, 32], [54, 54], [6, 54]], SEA);
		for (const y of [32, 40, 48]) draw(s, wave(y), 1.1);
		loop(s, ellipse(42, 16, 5, 5, 14), 1);
	}),
);
write(
	'events-pass-sleeve-b1',
	sleeve(1363, (s) => {
		dab(s, [[6, 6], [54, 6], [54, 40], [6, 40]], NIGHT);
		draw(s, arc(40, 18, 7, 7, 70, 290, 12), 1.3);
		draw(s, arc(44, 16, 6, 6, 100, 260, 10), 0.9);
		loop(s, roundRect(9, 34, 45, 50, 3), 1.4);
		for (const x of [13, 21, 29]) loop(s, roundRect(x, 37, x + 6, 42, 1), 0.8);
		for (const x of [15, 38]) loop(s, ellipse(x, 51, 3, 3, 10), 1.1);
		for (const [x, y] of [[30, 10], [24, 24], [12, 26], [50, 30]] as P[]) dot(s, x, y, 0.8);
	}),
);
write(
	'events-pass-sleeve-b2',
	sleeve(1364, (s) => {
		const heart: P[] = [[30, 47], [14, 31], [15, 20], [23, 16], [30, 23], [37, 16], [45, 20], [46, 31]];
		dab(s, heart, HEART);
		loop(s, heart, 1.6);
		draw(s, [[20, 22], [24, 20]], 0.8);
		shade(s, [[32, 26], [44, 22], [45, 31], [31, 44]], -0.9, 1.8);
	}),
);
