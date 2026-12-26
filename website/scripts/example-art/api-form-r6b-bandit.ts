// The one-armed bandit for API routes "a form can post straight to an endpoint": the cabinet, its reels (a duck, a sock, a sandwich), the arm, the chips and the coins.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-r6b-bandit.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const LILAC = '#b9a3d6';
const GLASS = '#1d1b22';
const CREAM = '#fbf6ea';
const ORANGE = '#f2a65a';
const BREAD = '#f2cf8c';
const fill = (s: Sheet, pts: P[], colour: string) => (s.wash += `<path fill="${colour}" d="${wash(pts, s.seed++, 0.2, 0.4)}"/>`);

// The scene is 200 x 270: the counter top is y 212, the cabinet (24..156, 30..206), the reel window (32..148, 66..128), the tray (34..146, 172..204).
const COUNTER = 212;
export const BULBS: P[] = Array.from({ length: 7 }, (_, i) => {
	const a = ((198 + i * 24) * Math.PI) / 180;
	return [90 + Math.cos(a) * 50, 38 + Math.sin(a) * 24];
});

function cabinet(): string {
	const s = sheet(7301);
	const crown: P[] = [...arc(90, 40, 62, 34, 180, 360, 24)];
	const body = roundRect(24, 34, 156, 206, 5);
	const panel = roundRect(30, 134, 150, 168, 3);
	const tray: P[] = [[36, 176], [144, 176], [148, 190], [32, 190]];
	const chute = roundRect(80, 150, 120, 162, 3);
	const display = roundRect(46, 40, 134, 59, 3);
	const window = roundRect(32, 66, 148, 128, 4);
	const boss = roundRect(156, 111, 168, 129, 3);

	draw(s, [[0, COUNTER], [200, COUNTER + 0.5]], 1.6);
	shade(s, box(0, COUNTER + 1.5, 200, 270), 0.6, 5);
	dab(s, crown, LILAC);
	dab(s, panel, LILAC);
	const marks = onAccent(s, () => {
		loop(s, crown, 1.6);
		shade(s, arc(90, 40, 62, 34, 300, 360, 8).concat([[148, 40], [120, 40]]), -0.9, 2.2);
		for (const [x, y] of BULBS) {
			loop(s, ellipse(x, y, 4, 4, 12), 1.1);
			draw(s, [[x - 1.5, y - 1], [x - 0.5, y - 2]], 0.6);
		}
		loop(s, panel, 1.3);
		for (const x of [40, 140]) loop(s, ellipse(x, 151, 2, 2, 8), 0.8);
		draw(s, [[56, 151], [74, 151]], 0.9);
		draw(s, [[126, 151], [134, 151]], 0.9);
	});

	loop(s, body, 1.8);
	shade(s, [[146, 36], [156, 40], [156, 204], [146, 204]], -0.9, 2.4);
	draw(s, [[24, 132], [156, 132]], 1.1);
	draw(s, [[24, 170], [156, 170]], 1.1);

	fill(s, display, GLASS);
	loop(s, display, 1.3);
	fill(s, chute, GLASS);
	loop(s, chute, 1.3);
	loop(s, window, 1.6);

	loop(s, tray, 1.6);
	shade(s, tray, -0.35, 1.8);
	draw(s, [[30, 206], [24, 210], [156, 210], [150, 206]], 1.2);

	loop(s, boss, 1.4);
	shade(s, [[162, 112], [168, 114], [168, 128], [162, 128]], -0.9, 1.6);
	for (const x of [64, 116]) dot(s, x, 36, 1.2);

	return finish(s, '0 0 200 270', [body, crown, tray, boss], marks);
}

// The glass over the reels: the frame's bars, the drum's curve shaded at top and bottom, and the pay line's pointers.
function glass(): string {
	const s = sheet(7351);
	const bars = [71.5, 108.5].map((x) => box(x - 1.5, 66, x + 1.5, 128));
	for (const bar of bars) loop(s, bar, 0.9);
	for (const [x, dir] of [[34, 1], [146, -1]] as P[]) dab(s, [[x, 93], [x + dir * 6, 97], [x, 101]], RED);
	const marks = onAccent(s, () => {
		for (const [x0, x1] of [[35, 70], [73, 107], [110, 145]]) {
			shade(s, box(x0, 68, x1, 75), 0.15, 1.7);
			shade(s, box(x0, 119, x1, 126), -0.15, 1.7);
		}
		for (const [x, dir] of [[34, 1], [146, -1]] as P[]) loop(s, [[x, 93], [x + dir * 6, 97], [x, 101]], 0.9);
	});
	return finish(s, '32 66 116 62', bars, marks);
}

// One reel's strip, 34 x 162: a duck, a sock and a sandwich, top to bottom; it repeats down the drum.
function strip(): string {
	const s = sheet(7401);
	fill(s, box(-2, -2, 36, 164), CREAM);
	const marks = onAccent(s, () => {
		duck(s, 0);
		sock(s, 54);
		sandwich(s, 108);
		for (const y of [0, 54, 108]) draw(s, [[3, y + 0.3], [31, y + 0.3]], 0.5);
	});
	return finish(s, '0 0 34 162', [], marks);
}

function duck(s: Sheet, top: number) {
	const body: P[] = [[6, top + 30], [9, top + 38], [18, top + 42], [27, top + 40], [31, top + 33], [26, top + 30], [20, top + 31], [12, top + 28]];
	const head = ellipse(22, top + 21, 6.5, 6.5, 16);
	const beak: P[] = [[27.5, top + 20], [33, top + 21.5], [28, top + 24]];
	s.wash += `<path fill="${YELLOW}" d="${wash(body, s.seed++, 0.3, 0.5)}"/><path fill="${YELLOW}" d="${wash(head, s.seed++, 0.3, 0.5)}"/><path fill="${ORANGE}" d="${wash(beak, s.seed++, 0.2, 0.3)}"/>`;
	loop(s, body, 1.2);
	loop(s, head, 1.2);
	loop(s, beak, 0.9);
	dot(s, 23.5, top + 19.5, 1.1);
	draw(s, [[12, top + 33], [18, top + 36], [23, top + 33]], 0.8);
	draw(s, [[19, top + 14.5], [20, top + 12], [22.5, top + 13]], 0.7);
	draw(s, [[4, top + 45], [11, top + 44], [20, top + 46], [30, top + 44]], 0.7);
}

function sock(s: Sheet, top: number) {
	const leg: P[] = [[10, top + 8], [22, top + 8], [22, top + 32], [30, top + 38], [31, top + 45], [25, top + 48], [14, top + 44], [10, top + 38]];
	s.wash += `<path fill="${CREAM}" d="${wash(leg, s.seed++, 0.2, 0.4)}"/>`;
	for (const y of [11, 17]) s.wash += `<path fill="${RED}" d="${wash(box(10.5, top + y, 21.5, top + y + 3), s.seed++, 0.2, 0.3)}"/>`;
	loop(s, leg, 1.2);
	draw(s, [[10, top + 10.5], [22, top + 10.5]], 0.7);
	for (const y of [11, 14, 17, 20]) draw(s, [[10.5, top + y], [21.5, top + y]], 0.6);
	loop(s, ellipse(26.5, top + 42.5, 2.6, 2.2, 10), 0.8);
	s.wash += `<path fill="${PINK}" d="${wash(ellipse(26.5, top + 42.5, 2.2, 1.8, 10), s.seed++, 0.1, 0.2)}"/>`;
	draw(s, [[13, top + 26], [15, top + 30]], 0.6);
}

function sandwich(s: Sheet, top: number) {
	const crust = (y: number, h: number): P[] => roundRect(5, top + y, 29, top + y + h, 3);
	const lettuce: P[] = Array.from({ length: 13 }, (_, i): P => [4 + i * 2.2, top + 25 + (i % 2) * 2.4]).concat([[30, top + 29], [4, top + 29]]);
	const tomato = box(6, top + 29, 28, top + 32);
	s.wash += `<path fill="${BREAD}" d="${wash(crust(16, 9), s.seed++, 0.2, 0.3)}"/><path fill="${BREAD}" d="${wash(crust(32, 8), s.seed++, 0.2, 0.3)}"/>`;
	s.wash += `<path fill="${GREEN}" d="${wash(lettuce, s.seed++, 0.2, 0.3)}"/><path fill="${RED}" d="${wash(tomato, s.seed++, 0.2, 0.3)}"/>`;
	loop(s, crust(16, 9), 1.2);
	loop(s, crust(32, 8), 1.2);
	draw(s, lettuce.slice(0, 13), 0.9);
	draw(s, [[6, top + 30.5], [28, top + 30.5]], 0.6);
	draw(s, [[17, top + 17], [17, top + 6]], 0.9);
	s.wash += `<path fill="${GREEN}" d="${wash(ellipse(17, top + 7, 2.6, 2.6, 10), s.seed++, 0.1, 0.2)}"/>`;
	loop(s, ellipse(17, top + 7, 2.6, 2.6, 10), 0.8);
	for (const [x, y] of [[10, 19], [21, 20], [14, 36], [24, 35]] as P[]) dot(s, x, top + y, 0.5);
}

// The arm, 28 x 106: a rod out of the cabinet's side at (0, 100), up to the ball at (14, 14).
function arm(): string {
	const s = sheet(7451);
	const rod: P[] = [[0, 97.5], [12, 97.5], [12, 22], [16, 22], [16, 102.5], [0, 102.5]];
	const ball = ellipse(14, 13, 11, 11, 28);
	dab(s, ball, PINK);
	const marks = onAccent(s, () => {
		loop(s, ball, 1.5);
		shade(s, arc(14, 13, 11, 11, 10, 120, 8).concat([[14, 18]]), -0.9, 1.8);
		draw(s, arc(14, 13, 6.5, 6.5, 200, 250, 5), 1);
	});
	loop(s, rod, 1.4);
	shade(s, [[14.5, 24], [16, 24], [16, 101], [14.5, 101]], -0.9, 1);
	return finish(s, '0 0 28 106', [rod], marks);
}

// The three chips, side by side, 44 x 44 each: 1 blue, 5 red, 20 green, with edge marks.
function chips(): string {
	const s = sheet(7501);
	const papers: P[][] = [];
	let marks = '';
	for (const [i, colour] of [BLUE, RED, GREEN].entries()) {
		const cx = 22 + i * 44;
		const rim = ellipse(cx, 22, 19, 19, 36);
		const face = ellipse(cx, 22, 12.5, 12.5, 28);
		dab(s, rim, colour);
		papers.push(face);
		marks += onAccent(s, () => {
			loop(s, rim, 1.6);
			loop(s, face, 1.1);
			for (let k = 0; k < 6; k++) {
				const a = (k / 6) * Math.PI * 2 + 0.3;
				const at = (r: number): P => [cx + Math.cos(a) * r, 22 + Math.sin(a) * r];
				const side = (r: number, d: number): P => [cx + Math.cos(a + d) * r, 22 + Math.sin(a + d) * r];
				s.wash += `<path fill="${CREAM}" d="${wash([side(13.5, -0.16), side(18.2, -0.12), side(18.2, 0.12), side(13.5, 0.16)], s.seed++, 0.1, 0.2)}"/>`;
				draw(s, [at(13.5), at(18.2)], 0.5);
			}
			draw(s, arc(cx, 22, 15.5, 15.5, 200, 250, 6), 0.7);
		});
	}
	return finish(s, '0 0 132 44', papers, marks);
}

// Laid over everything: the coin tray's front lip, so coins sit inside it, and the rack the chips stand in.
function rack(): string {
	const s = sheet(7551);
	const lip: P[] = [[30, 189], [150, 189], [151, 200], [143, 206], [37, 206], [29, 200]];
	loop(s, lip, 1.6);
	draw(s, [[33, 193], [147, 193]], 0.8);
	shade(s, [[33, 194], [147, 194], [146, 204], [34, 204]], 0.2, 3.4);
	const front: P[] = [[20, 252], [180, 252], [178, 266], [22, 266]];
	const wood = '#c79a6b';
	dab(s, front, wood);
	const marks = onAccent(s, () => {
		loop(s, front, 1.5);
		for (const x of [54, 100, 146]) draw(s, arc(x, 252, 14, 3, 0, 180, 8), 0.9);
		draw(s, [[30, 259], [60, 258.5]], 0.5);
		draw(s, [[120, 261], [160, 260.5]], 0.5);
	});
	return finish(s, '0 0 200 270', [lip], marks);
}

// A coin, 12 x 12.
function coin(): string {
	const s = sheet(7601);
	const face = ellipse(6, 6, 5, 5, 18);
	dab(s, face, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, face, 1);
		loop(s, ellipse(6, 6, 3, 3, 12), 0.6);
	});
	return finish(s, '0 0 12 12', [], marks);
}

// The bulbs lit, for the jackpot, laid over the crown.
function lit(): string {
	const s = sheet(7651);
	for (const [x, y] of BULBS) fill(s, ellipse(x, y, 4.6, 4.6, 16), YELLOW);
	const marks = onAccent(s, () => {
		for (const [x, y] of BULBS) loop(s, ellipse(x, y, 4, 4, 12), 1.1);
	});
	for (const [x, y] of BULBS)
		for (let k = 0; k < 8; k++) {
			const a = (k / 8) * Math.PI * 2;
			draw(s, [[x + Math.cos(a) * 6.5, y + Math.sin(a) * 6.5], [x + Math.cos(a) * 8.5, y + Math.sin(a) * 8.5]], 0.8);
		}
	return finish(s, '0 0 200 70', [], marks);
}

write('bandit-cabinet', cabinet());
write('bandit-glass', glass());
write('bandit-strip', strip());
write('bandit-arm', arm());
write('bandit-chips', chips());
write('bandit-rack', rack());
write('bandit-coin', coin());
write('bandit-lit', lit());
