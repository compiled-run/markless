// The well for the Events "wake without a person" sample: a deep stone shaft in a short window, with a frog asleep on the water at the bottom.
import { PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, filled, over, wave, zed } from './events-wake-kit.ts';

// The scene is 175 x 575: 1rem is 12.5 units. The shaft runs x 48..127 from the ground down to the water.
const W = 175;
const GROUND = 118;
const WATER = 532;
const L = 48;
const R = 127;
const MID = (L + R) / 2;

function stones(s: Sheet, x0: number, x1: number, y0: number, y1: number, seed: number) {
	let row = 0;
	for (let y = y0; y < y1; y += 13, row++) {
		const tall = Math.min(13, y1 - y);
		let x = x0 + (row % 2 ? -6 : 0) + ((seed * (row + 3)) % 5);
		while (x < x1) {
			const wide = 12 + ((seed * 7 + row * 5 + Math.round(x)) % 7);
			const a = Math.max(x0, x);
			const b = Math.min(x1, x + wide);
			if (b - a > 3) loop(s, roundRect(a + 0.8, y + 0.8, b - 0.8, y + tall - 0.8, 2.5, 3), 0.9);
			x += wide;
		}
	}
}

function well(): string {
	const s = sheet(2101);

	// The earth either side of the shaft: sparse hatching, a pebble or two, a worm.
	shade(s, box(0, GROUND + 2, 30, 575), 0.6, 4.2);
	shade(s, box(145, GROUND + 2, W, 575), 0.6, 4.2);
	for (const [x, y, r] of [[10, 170, 3], [22, 300, 2.4], [158, 230, 2.8], [165, 410, 3.4], [8, 470, 2.6], [160, 520, 2]])
		loop(s, ellipse(x, y, r * 1.3, r, 10), 0.9);
	draw(s, [[150, 340], [154, 336], [158, 340], [162, 336], [166, 339]], 1.4);
	dot(s, 166.5, 338.5, 0.6);

	// Stone walls, then the shaft's dark inside, darker as it goes down.
	stones(s, 30, L, GROUND, WATER, 3);
	stones(s, R, 145, GROUND, WATER, 5);
	draw(s, [[L, GROUND], [L - 0.5, WATER + 6]], 1.8);
	draw(s, [[R, GROUND], [R + 0.5, WATER + 6]], 1.8);
	draw(s, [[30, GROUND], [30, 575]], 1);
	draw(s, [[145, GROUND], [145, 575]], 1);
	shade(s, box(L + 1, GROUND + 1, R - 1, 330), -0.9, 3.6);
	shade(s, box(L + 1, 330, R - 1, WATER - 4), -0.9, 2.8);
	shade(s, box(L + 1, GROUND + 1, L + 9, WATER - 4), 0.6, 2.4);

	// The ground line and grass tufts.
	draw(s, [[0, GROUND], [30, GROUND + 0.5]], 1.6);
	draw(s, [[145, GROUND + 0.5], [W, GROUND]], 1.6);
	for (const x of [6, 18, 152, 166])
		for (const [dx, dy] of [[-2, -6], [0, -8], [2.5, -5]]) draw(s, [[x, GROUND], [x + dx, GROUND + dy]], 0.9);

	// The rim: a ring of stones above ground, its far edge an ellipse.
	const rimTop = 96;
	loop(s, ellipse(MID, rimTop, 54, 9, 40), 1.6);
	draw(s, arc(MID, rimTop, 40, 6, 180, 360, 20), 1.1);
	shade(s, arc(MID, rimTop, 40, 6, 180, 360, 20).concat(arc(MID, rimTop, 40, 6, 0, 0, 1)), -0.9, 1.6);
	draw(s, [[MID - 54, rimTop], [MID - 54, GROUND]], 1.6);
	draw(s, [[MID + 54, rimTop], [MID + 54, GROUND]], 1.6);
	for (const [y, from] of [[rimTop + 9, MID - 50], [rimTop + 17, MID - 54]] as P[])
		for (let x = from; x < MID + 50; x += 14) draw(s, [[x, y - 8.5], [x + 1, y]], 0.9);
	draw(s, arc(MID, rimTop + 9, 54, 4, 0, 180, 20), 1.1);
	draw(s, arc(MID, rimTop + 17, 54, 4, 0, 180, 20), 1.1);
	shade(s, [[MID + 30, rimTop + 6], [MID + 54, rimTop], [MID + 54, GROUND], [MID + 30, GROUND]], -0.9, 2);

	// The little roof on two posts, with the winch and its crank.
	for (const x of [MID - 46, MID + 46]) {
		draw(s, [[x, rimTop - 3], [x, 40]], 2);
		draw(s, [[x + 3, rimTop - 4], [x + 3, 42]], 0.8);
	}
	const roof: P[] = [[MID - 64, 46], [MID, 6], [MID + 64, 46]];
	loop(s, [...roof, [MID + 58, 50], [MID - 58, 50]], 1.7);
	shade(s, [[MID, 9], [MID + 60, 46], [MID + 56, 49], [MID, 14]], -0.9, 1.9);
	for (let i = 1; i < 5; i++) draw(s, [[MID - 64 + i * 12.5, 46 - i * 7.8], [MID - 64 + i * 12.5 + 4, 49]], 0.7);
	loop(s, roundRect(MID - 46, 56, MID + 46, 66, 4), 1.4);
	shade(s, box(MID - 44, 61, MID + 44, 65), -0.9, 1.6);
	for (let x = MID - 30; x <= MID + 30; x += 6) draw(s, arc(x, 61, 2.5, 5, 270, 450, 6), 0.7);
	draw(s, [[MID + 46, 61], [MID + 55, 61], [MID + 55, 74]], 1.5);
	loop(s, roundRect(MID + 52, 74, MID + 58, 82, 2), 1.2);


	// Things on the way down: a root, a web with its spider, a lost boot on a ledge.
	draw(s, [[L, 228], [L + 9, 232], [L + 13, 241], [L + 12, 252]], 1.3);
	draw(s, [[L + 9, 232], [L + 18, 236], [L + 20, 244]], 0.9);
	draw(s, [[L + 13, 241], [L + 8, 248]], 0.8);
	const hub: P = [R - 14, 318];
	for (const a of [180, 215, 250, 285]) draw(s, [hub, [hub[0] + Math.cos((a * Math.PI) / 180) * 18, hub[1] + Math.sin((a * Math.PI) / 180) * 18]], 0.5);
	draw(s, [[R, 318], hub], 0.5);
	for (const r of [5, 10, 15]) draw(s, arc(hub[0], hub[1], r, r, 180, 300, 8), 0.5);
	draw(s, [[hub[0] - 4, 300], [hub[0] - 4, 326]], 0.5);
	loop(s, ellipse(hub[0] - 4, 328, 2.6, 2.2, 10), 1);
	for (const side of [-1, 1]) draw(s, [[hub[0] - 4, 328], [hub[0] - 4 + side * 4, 325], [hub[0] - 4 + side * 6, 329]], 0.6);
	draw(s, [[R, 432], [R - 18, 432]], 1.6);
	shade(s, box(R - 18, 432, R - 1, 436), -0.9, 1.4);
	loop(s, [[R - 16, 431], [R - 16, 416], [R - 9, 415], [R - 9, 424], [R - 3, 426], [R - 3, 431]], 1.3);
	draw(s, [[R - 15, 419], [R - 10, 419]], 0.7);

	// Water at the bottom, with lily pads; the middle one is where the frog sits.
	shade(s, box(L + 1, WATER + 4, R - 1, 575), 0.6, 2.4);
	draw(s, wave(L + 1, R - 1, WATER, 1.2, 14), 1.4);
	for (const y of [WATER + 12, WATER + 26]) draw(s, wave(L + 8, R - 8, y, 0.9, 11), 0.7);
	const pad = ellipse(MID, WATER + 6, 26, 6, 26);
	dab(s, pad, GREEN);
	loop(s, pad, 1.3);
	draw(s, [[MID, WATER + 6], [MID + 22, WATER + 3]], 0.9);
	for (const [x, y, r] of [[L + 10, WATER + 18, 8], [R - 12, WATER + 14, 6]]) {
		const small = ellipse(x, y, r, r * 0.35, 16);
		dab(s, small, GREEN);
		loop(s, small, 1);
	}
	loop(s, ellipse(R - 26, WATER + 22, 3, 2, 8), 0.8);
	dab(s, ellipse(R - 26, WATER + 21, 3.4, 2.4, 8), PINK);

	// The rope, down to a bucket hanging just inside the shaft, drawn over the dark.
	const top = sheet(2131);
	draw(top, [[MID - 1, 66], [MID - 0.5, 120], [MID, 156]], 1.1);
	draw(top, [[MID - 11, 160], [MID, 154], [MID + 11, 160]], 0.9);
	const pail: P[] = [[MID - 12, 160], [MID + 12, 160], [MID + 9.5, 178], [MID - 9.5, 178]];
	loop(top, pail, 1.5);
	for (const y of [165, 173]) draw(top, [[MID - 11, y], [MID + 11, y]], 0.8);
	shade(top, [[MID + 4, 161], [MID + 11, 161], [MID + 9, 177], [MID + 4, 177]], -0.9, 1.6);
	return over(filled(s, `0 0 ${W} 575`, []), top, [pail]);
}

// The frog, 56 x 44: asleep, eyes shut with a "z" rising; awake, eyes wide and its throat puffed out.
function frog(awake: boolean): string {
	const s = sheet(awake ? 2171 : 2151);
	const cy = awake ? 28 : 31;
	const body = ellipse(28, cy, 19, awake ? 12 : 10, 30);
	const legs: P[][] = [
		[[11, cy + 2], [4, cy + 8], [8, 42], [17, 42]],
		[[45, cy + 2], [52, cy + 8], [48, 42], [39, 42]],
	];
	dab(s, body, GREEN);
	for (const leg of legs) dab(s, leg, GREEN);
	for (const leg of legs) draw(s, leg, 1.4);
	for (const x of [20, 36]) draw(s, [[x, cy + 8], [x - 1, 42], [x - 4, 43]], 1.2);
	loop(s, body, 1.6);
	shade(s, arc(28, cy, 19, awake ? 12 : 10, 10, 120, 10).concat([[30, cy + 4]]), -0.9, 2.2);
	for (const x of [18, 38]) {
		const bump = ellipse(x, cy - 10, 6.5, 6, 16);
		dab(s, bump, GREEN);
		loop(s, bump, 1.4);
		if (awake) {
			loop(s, ellipse(x, cy - 10.5, 3.8, 3.8, 12), 0.9);
			dot(s, x + 0.5, cy - 10, 1.8);
		} else draw(s, arc(x, cy - 11, 3.6, 2.4, 20, 160, 8), 1.2);
	}
	if (awake) {
		const sac = ellipse(28, cy + 7, 7, 5.5, 16);
		dab(s, sac, PINK);
		loop(s, sac, 1.1);
		draw(s, arc(28, cy - 2, 9, 3.5, 15, 165, 10), 1.3);
	} else {
		draw(s, arc(28, cy - 3, 8, 2.5, 25, 155, 10), 1.1);
		dab(s, ellipse(48, 6, 9, 7, 14), '#efe6d2');
		draw(s, zed(44, 6, 5), 1.1);
		draw(s, zed(51, 0, 3.6), 0.9);
	}
	// On the dark page the frog keeps its pastel, so its lines stay dark ink.
	const night = '<style>@media(prefers-color-scheme:dark){.i{fill:#2d2a24}.h{stroke:#2d2a24}path[opacity=".85"]{opacity:1}}</style>';
	return filled(s, '0 0 56 44', [body, ...legs]).replace('</svg>', `${night}</svg>`);
}

write('events-wake-well', well());
write('events-wake-frog', frog(false));
write('events-wake-frog-awake', frog(true));
