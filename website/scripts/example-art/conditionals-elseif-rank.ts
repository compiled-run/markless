// The rank screen for the Conditionals "@else if" variants: the end of a level, the hero at the flag, and the stamp S, A, B or C.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 170 with the ground at y 150; the stamp is centred at (180, 72).
const GROUND = 150;
const VIEW = '0 0 240 170';

function level(): string {
	const s = sheet(7601);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	for (let x = 0; x < 240; x += 20) draw(s, [[x, GROUND], [x, 170]], 0.9);
	draw(s, [[0, 160], [240, 160.4]], 0.9);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 5);

	// Two far hills and a cloud.
	draw(s, arc(30, GROUND, 40, 30, 180, 360, 16), 1.1);
	draw(s, arc(214, GROUND, 46, 22, 180, 360, 16), 1.1);
	draw(s, [[98, 30], ...arc(110, 30, 12, 9, 180, 300, 6), ...arc(126, 24, 12, 11, 210, 340, 6), ...arc(140, 30, 9, 8, 240, 360, 6), [98, 30]], 1);

	// The flag at the end of the level.
	draw(s, [[34, GROUND], [34, 46]], 1.7);
	draw(s, [[37, GROUND], [37, 46]], 1.2);
	loop(s, ellipse(35.5, 43, 3.4, 3.4, 10), 1.2);
	loop(s, [[28, GROUND], [44, GROUND], [42, 142], [30, 142]], 1.3);
	const flag: P[] = [[37, 50], [66, 58], [37, 70]];
	dab(s, flag, GREEN);
	const flagInk = onAccent(s, () => loop(s, flag, 1.3));

	// The hero, front on, both arms up.
	const hero: P[] = [[78, 100], [96, 100], [100, 130], [74, 130]];
	dab(s, hero, BLUE);
	const tunic = onAccent(s, () => {
		loop(s, hero, 1.5);
		draw(s, [[76, 118], [98, 118]], 1.1);
	});
	loop(s, ellipse(87, 88, 10, 11, 20), 1.5);
	dot(s, 83.5, 87, 1.4);
	dot(s, 90.5, 87, 1.4);
	draw(s, arc(87, 91, 5, 3.5, 20, 160, 8), 1.1);
	for (const [x, lean] of [[80, -3], [85, -1], [90, 1], [95, 3]] as P[]) draw(s, [[x, 79], [x + lean, 72]], 1.2);
	draw(s, [[78, 102], [68, 88], [64, 76]], 1.5);
	draw(s, [[96, 102], [106, 88], [110, 76]], 1.5);
	for (const x of [81, 93]) draw(s, [[x, 130], [x, GROUND - 2]], 1.6);
	for (const x of [81, 93]) draw(s, [[x - 4, GROUND - 1], [x + 4, GROUND - 1]], 1.6);

	return finish(s, VIEW, [ellipse(87, 88, 10, 11, 20)], flagInk + tunic);
}

const LETTERS: Record<string, P[][]> = {
	s: [[[10, -13], [2, -18], [-8, -16], [-11, -8], [-6, -2], [6, 2], [11, 9], [8, 16], [-2, 18], [-11, 13]]],
	a: [[[-13, 18], [0, -18], [13, 18]], [[-7, 5], [7, 5]]],
	b: [[[-9, -18], [-9, 18]], [[-9, -18], [4, -18], [10, -12], [10, -6], [4, -1], [-9, -1]], [[-9, -1], [6, -1], [12, 5], [12, 12], [6, 18], [-9, 18]]],
	c: [arc(2, 0, 12, 18, 40, 320, 16)],
};

const star = (cx: number, cy: number, r: number): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = ((i * 36 - 90) * Math.PI) / 180;
		const k = i % 2 ? r * 0.45 : r;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as P;
	});

// The stamp: a square of the rank's colour with its letter inked heavy, and three star slots under it, `earned` of them filled.
function stamp(rank: string, colour: string, earned: number): string {
	const s = sheet(7631 + rank.charCodeAt(0));
	const pad = roundRect(148, 30, 212, 94, 8);
	dab(s, pad, colour);
	const slots = [158, 180, 202].map((x, i) => star(x, i === 1 ? 112 : 116, 10));
	slots.slice(0, earned).forEach((slot) => dab(s, slot, YELLOW));
	const marks = onAccent(s, () => {
		loop(s, pad, 2.2);
		loop(s, roundRect(153, 35, 207, 89, 5), 1.1);
		for (const stroke of LETTERS[rank]!) draw(s, stroke.map(([x, y]) => [180 + x * 1.1, 62 + y * 1.1] as P), 3.6);
		slots.slice(0, earned).forEach((slot) => loop(s, slot, 1.1));
	});
	slots.slice(earned).forEach((slot) => loop(s, slot, 1));
	return finish(s, VIEW, [], marks);
}

// One coin, 16 x 18, for the row of coins you have grabbed.
function coin(): string {
	const s = sheet(7681);
	const face = ellipse(8, 9, 6.5, 7.5, 16);
	dab(s, face, YELLOW);
	return finish(s, '0 0 16 18', [], onAccent(s, () => {
		loop(s, face, 1.2);
		draw(s, [[8, 5.5], [8, 12.5]], 1.1);
	}));
}

write('elseif-rank-level', level());
write('elseif-rank-coin', coin());
for (const [rank, colour, earned] of [['s', YELLOW, 3], ['a', GREEN, 2], ['b', BLUE, 1], ['c', PINK, 0]] as const) write(`elseif-rank-${rank}`, stamp(rank, colour, earned));
