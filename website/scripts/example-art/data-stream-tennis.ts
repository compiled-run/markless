// The tennis match centre for the Page data "slow data" round: a grass court seen from behind the baseline with its stands and scoreboard (160 x 160), and the two players (24 x 36 each: near, far).
// Run from website/: node --experimental-strip-types scripts/example-art/data-stream-tennis.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, frames, part } from './shared-kit.ts';

const GRASS = '#a9cf8a';
const STAND = '#c9b6e4';
const BOARD = '#3b4a3f';
const SKIN = ['#f2c9a5', '#b07a52'];
const KIT = ['#f7a8c4', '#7fb0d8'];

const W = 160;
const H = 160;
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const court = sheet(53101);
let marks = '';
// The stands behind the far baseline, full of people.
marks += part(court, () => {
	const stand = box(0, 8, W, 54);
	dab(court, stand, STAND);
	for (let row = 0; row < 6; row++) draw(court, [[0, 14 + row * 7], [W, 14.3 + row * 7]], 0.6);
	for (let row = 0; row < 6; row++)
		for (let x = 4 + (row % 2) * 4; x < W; x += 8) {
			loop(court, ellipse(x, 11 + row * 7, 1.6, 1.8, 8), 0.6);
			draw(court, arc(x, 15 + row * 7, 2.6, 1.6, 200, 340, 6), 0.6);
		}
});
draw(court, [[0, 54], [W, 54.3]], 1.2);
// The scoreboard over the stand, left blank for the page to write on.
marks += part(court, () => {
	const board = roundRect(44, 0.5, 116, 9, 1.5);
	dab(court, board, BOARD);
	loop(court, board, 1);
});
// The court in perspective: far baseline narrow, near baseline wide.
const far: [P, P] = [[40, 62], [120, 62]];
const near: [P, P] = [[4, 154], [156, 154]];
marks += part(court, () => {
	const grass: P[] = [[0, 55], [W, 55], [W, H], [0, H]];
	dab(court, grass, GRASS);
	for (let k = 0; k < 7; k += 2) {
		const stripe: P[] = [lerp(far[0], near[0], k / 7), lerp(far[1], near[1], k / 7), lerp(far[1], near[1], (k + 1) / 7), lerp(far[0], near[0], (k + 1) / 7)];
		dab(court, stripe, '#bddc9f');
	}
	const lineIn = (t: number) => [lerp(far[0], near[0], t), lerp(far[1], near[1], t)] as [P, P];
	draw(court, [far[0], far[1]], 1.3);
	draw(court, [near[0], near[1]], 1.3);
	draw(court, [far[0], near[0]], 1.3);
	draw(court, [far[1], near[1]], 1.3);
	for (const side of [0.12, 0.88]) draw(court, [lerp(far[0], far[1], side), lerp(near[0], near[1], side)], 0.9);
	for (const t of [0.22, 0.78]) {
		const [a, b] = lineIn(t);
		draw(court, [lerp(a, b, 0.12), lerp(b, a, 0.12)], 0.9);
	}
	const [l1, r1] = lineIn(0.22);
	const [l2, r2] = lineIn(0.78);
	draw(court, [lerp(l1, r1, 0.5), lerp(l2, r2, 0.5)], 0.9);
	const [nl, nr] = lineIn(0.45);
	const net: P[] = [[nl[0] - 4, nl[1] - 9], [nr[0] + 4, nr[1] - 9], [nr[0] + 4, nr[1]], [nl[0] - 4, nl[1]]];
	dab(court, net, '#e9f1e0');
	draw(court, [net[0]!, net[1]!], 1.4);
	draw(court, [net[3]!, net[2]!], 0.8);
	for (let k = 0; k <= 24; k++) {
		const x = nl[0] - 4 + ((nr[0] - nl[0] + 8) * k) / 24;
		draw(court, [[x, nl[1] - 9], [x, nl[1]]], 0.35);
	}
	for (let k = 1; k < 4; k++) draw(court, [[nl[0] - 4, nl[1] - 9 + k * 2.2], [nr[0] + 4, nl[1] - 9 + k * 2.2]], 0.35);
	for (const x of [nl[0] - 4, nr[0] + 4]) draw(court, [[x, nl[1] - 10], [x, nl[1] + 1]], 1.4);
});

function player(s: Sheet, x: number, i: number) {
	const [skin, kit] = [SKIN[i]!, KIT[i]!];
	const shirt: P[] = [[x + 7, 14], [x + 17, 14], [x + 18, 24], [x + 6, 24]];
	dab(s, shirt, kit);
	loop(s, shirt, 1);
	const head = ellipse(x + 12, 9, 4.2, 4.6, 16);
	dab(s, head, skin);
	loop(s, head, 1);
	draw(s, arc(x + 12, 7.5, 4.6, 3, 190, 350, 8), 1.6);
	if (i === 0) {
		dot(s, x + 10.5, 9, 0.6);
		dot(s, x + 13.5, 9, 0.6);
	}
	draw(s, [[x + 8, 24], [x + 7, 34]], 1.3);
	draw(s, [[x + 16, 24], [x + 17, 34]], 1.3);
	draw(s, [[x + 7, 16], [x + 3, 22]], 1.1);
	draw(s, [[x + 17, 16], [x + 21, 12]], 1.1);
	loop(s, ellipse(x + 21.5, 7.5, 2.4, 3.4, 12), 0.9);
	draw(s, [[x + 20, 10], [x + 21, 12]], 0.8);
	shade(s, [[x + 13, 15], [x + 17, 15], [x + 18, 24], [x + 13, 24]], -0.9, 1.8);
}

write('data-stream-court', finish(court, `0 0 ${W} ${H}`, [], marks));
write('data-stream-players', frames(53201, 24, 36, 2, (s, x, i) => part(s, () => player(s, x, i))));
