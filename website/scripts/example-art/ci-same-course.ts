// The CI course for "Every check runs at home, with the same command": the commit in six poses, a bug, book stacks, clipboards, signs, the git push spring, the merge gate, touch controls and both worlds (a desk at home, a cloud bank on GitHub).
// Run from website/: node --experimental-strip-types scripts/example-art/ci-same-course.ts
import { PINK, YELLOW, arc, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';
import { wash } from '../../components/figures/ink/ink.ts';

const KRAFT = '#d9b384';
const CREAM = '#fbf3e2';
const BUG = '#e8735e';
const SKY = '#dcecf6';
const STEEL = '#c9d3df';
const BRASS = '#e8c25a';
const GREEN = '#8fc07a';

// Small sprites spill a smaller wash than the kit's default.
const tint = (s: Sheet, poly: P[], colour: string, grow = 0.5, rough = 0.8) => void (s.wash += `<path fill="${colour}" opacity="1" d="${wash(poly, s.seed++, grow, rough)}"/>`);
const shift = (pts: P[], dx: number, dy = 0): P[] => pts.map(([x, y]) => [x + dx, y + dy]);

// The commit: a round git node with a face, 24 x 28 a frame, feet on y 27.
type Pose = { legs: [P, P]; arms: [P, P]; eyes: 'dots' | 'wide' | 'x' | 'happy'; mouth: 'smile' | 'o' | 'grin' | 'wobble'; stretch: number };
const POSES: Pose[] = [
	{ legs: [[9, 27], [15, 27]], arms: [[3, 19], [21, 19]], eyes: 'dots', mouth: 'smile', stretch: 1 },
	{ legs: [[6, 26.5], [17.5, 27]], arms: [[3.5, 15], [21, 20]], eyes: 'dots', mouth: 'smile', stretch: 1 },
	{ legs: [[7, 23.5], [16.5, 24]], arms: [[3, 9], [21, 9]], eyes: 'wide', mouth: 'o', stretch: 0.95 },
	{ legs: [[5, 26], [19.5, 25]], arms: [[2, 7], [22.5, 10]], eyes: 'x', mouth: 'wobble', stretch: 1 },
	{ legs: [[10, 27.5], [14, 27.5]], arms: [[8, 0.8], [16, 0.8]], eyes: 'wide', mouth: 'o', stretch: 1.15 },
	{ legs: [[8.5, 27], [15.5, 27]], arms: [[2.5, 4], [21.5, 4]], eyes: 'happy', mouth: 'grin', stretch: 1 },
];
{
	const s = sheet(31001);
	let marks = '';
	POSES.forEach((pose, i) => {
		const ox = i * 24;
		const cy = 14 - (pose.stretch - 1) * 6;
		const ry = 8 * pose.stretch;
		const rx = 8 / Math.sqrt(pose.stretch);
		const body = shift(ellipse(12, cy, rx, ry, 26), ox);
		marks += part(s, () => {
			for (const [fx, fy] of pose.legs) {
				const hip: P = [fx < 12 ? 10 : 14, cy + ry - 1.5];
				draw(s, [[ox + hip[0], hip[1]], [ox + (hip[0] + fx) / 2, (hip[1] + fy) / 2 + 0.4], [ox + fx, fy - 1.2]], 1.1);
				loop(s, shift(ellipse(fx + (fx < 12 ? -0.6 : 0.6), fy - 0.9, 2.1, 1.1, 10), ox), 0.8);
				s.ink += '';
			}
			for (const [hx, hy] of pose.arms) {
				const shoulder: P = [hx < 12 ? 12 - rx + 0.8 : 12 + rx - 0.8, cy + 1];
				draw(s, [[ox + shoulder[0], shoulder[1]], [ox + (shoulder[0] + hx) / 2, (shoulder[1] + hy) / 2 + 0.6], [ox + hx, hy]], 1);
				dot(s, ox + hx, hy, 1.1);
			}
			tint(s, body, YELLOW, 0.4);
			loop(s, body, 1.4);
			loop(s, shift(ellipse(12, cy, rx - 2.6, ry - 2.6, 22), ox), 0.55);
			const ey = cy - 1.6;
			if (pose.eyes === 'x') {
				for (const ex of [9.6, 14.4]) {
					draw(s, [[ox + ex - 1, ey - 1], [ox + ex + 1, ey + 1]], 0.7);
					draw(s, [[ox + ex + 1, ey - 1], [ox + ex - 1, ey + 1]], 0.7);
				}
			} else if (pose.eyes === 'happy') {
				for (const ex of [9.6, 14.4]) draw(s, shift(arc(ex, ey + 0.6, 1.2, 1, 200, 340, 6), ox), 0.7);
			} else {
				for (const ex of [9.6, 14.4]) dot(s, ox + ex, ey, pose.eyes === 'wide' ? 1 : 0.75);
			}
			const my = cy + 2.2;
			if (pose.mouth === 'smile') draw(s, shift(arc(12, my - 1, 2.2, 1.6, 20, 160, 8), ox), 0.7);
			if (pose.mouth === 'grin') {
				const grin: P[] = shift([[9.3, my - 0.6], ...arc(12, my - 0.6, 2.7, 2.4, 0, 180, 10)], ox);
				dab(s, grin, PINK);
				loop(s, grin, 0.6);
			}
			if (pose.mouth === 'o') loop(s, shift(ellipse(12, my + 0.2, 0.9, 1.2, 10), ox), 0.6);
			if (pose.mouth === 'wobble') draw(s, shift([[9.6, my + 0.4], [10.8, my - 0.3], [12, my + 0.4], [13.2, my - 0.3], [14.4, my + 0.4]], ox), 0.6);
		});
	});
	save('ci-same-course-commit', finish(s, `0 0 ${24 * POSES.length} 28`, [], marks));
}

// The bug: a beetle 20 x 12, alive, then squashed flat.
{
	const s = sheet(31101);
	const marks = part(s, () => {
		const shell: P[] = [[3.5, 10], ...arc(10, 10, 6.6, 6.8, 180, 360, 14)];
		for (const x of [5.5, 9.5, 13.5]) draw(s, [[x, 9.8], [x - 1.4, 11.8]], 0.7);
		tint(s, shell, BUG);
		loop(s, shell, 1.1);
		draw(s, [[10, 3.4], [10, 9.8]], 0.5);
		for (const [x, y] of [[7, 6.5], [12.5, 5.5], [13.5, 8.2], [6.6, 8.8]] as const) dot(s, x, y, 0.7);
		const head = ellipse(17.6, 8, 2.4, 2.2, 12);
		tint(s, head, '#6a5446');
		loop(s, head, 0.9);
		dot(s, 18.4, 7.4, 0.45);
		draw(s, [[17.4, 6.1], [19.2, 6.6]], 0.55);
		draw(s, [[17, 6], [16.6, 3.2], [15.2, 2]], 0.5);
		draw(s, [[18.4, 6], [19.4, 3.4], [19.8, 1.8]], 0.5);
		// squashed, the second frame
		const flat: P[] = [[22, 11.2], ...arc(30, 11.2, 8, 1.8, 180, 360, 14)];
		for (const x of [23, 26, 34, 37]) draw(s, [[x + 0.5, 11], [x - 1.5 + (x > 30 ? 3 : 0), 11.8]], 0.6);
		tint(s, flat, BUG);
		loop(s, flat, 1);
		for (const ex of [36.6]) {
			draw(s, [[ex - 0.8, 8.4], [ex + 0.8, 10]], 0.5);
			draw(s, [[ex + 0.8, 8.4], [ex - 0.8, 10]], 0.5);
		}
		draw(s, arc(27, 5, 2.2, 1.2, 180, 520, 14), 0.45);
		draw(s, arc(33, 4, 1.8, 1, 180, 520, 12), 0.45);
	});
	save('ci-same-course-bug', finish(s, '0 0 40 12', [], marks));
}

// A stack of three books lying flat, 25 x 20: the course's step to jump onto.
{
	const s = sheet(31201);
	const marks = part(s, () => {
		const books: [number, number, number, number, string][] = [[1, 13.4, 24.2, 19.6, '#7fb0d8'], [2.6, 7, 23, 13.4, BUG], [1.6, 0.8, 23.8, 7, '#f2d38a']];
		books.forEach(([x0, y0, x1, y1, colour]) => {
			const cover = roundRect(x0, y0, x1, y1, 1);
			tint(s, cover, colour, 0.15, 0.3);
			loop(s, cover, 1);
			draw(s, [[x0 + 3, y0 + 0.6], [x0 + 3, y1 - 0.6]], 0.5);
			for (let y = y0 + 1.8; y < y1 - 1; y += 1.6) draw(s, [[x1 - 0.9, y], [x1 - 3.6, y]], 0.3);
		});
		draw(s, [[6, 16.6], [13, 16.6]], 0.45);
		draw(s, [[7.4, 10.2], [15, 10.2]], 0.45);
		draw(s, [[6.4, 3.9], [12, 3.9]], 0.45);
	});
	save('ci-same-course-books', finish(s, '0 0 25 20', [], marks));
}

// The level's end: a clipboard on a folding stand, 26 x 36 a frame: its box empty, then ticked.
{
	const s = sheet(31301);
	let marks = '';
	for (const ticked of [false, true]) {
		const ox = ticked ? 26 : 0;
		draw(s, [[ox + 9, 22], [ox + 5, 35.6]], 1);
		draw(s, [[ox + 17, 22], [ox + 21, 35.6]], 1);
		draw(s, [[ox + 13, 22], [ox + 13.4, 35.6]], 0.8);
		marks += part(s, () => {
			const board = roundRect(ox + 3, 3, ox + 23, 25, 1.4);
			tint(s, board, '#c99a66', 0.15, 0.3);
			loop(s, board, 1.1);
			const paper = box(ox + 5, 6, ox + 21, 23.4);
			tint(s, paper, CREAM, 0.05, 0.1);
			loop(s, paper, 0.6);
			const clip = roundRect(ox + 9.4, 1.4, ox + 16.6, 5.8, 1);
			tint(s, clip, STEEL, 0.1, 0.2);
			loop(s, clip, 0.8);
			for (const y of [17.6, 20.4]) draw(s, [[ox + 7.4, y], [ox + 18.6, y]], 0.35);
			const tick = box(ox + 9.4, 8.6, ox + 16.6, 15.4);
			if (ticked) tint(s, tick, GREEN, 0.05, 0.1);
			loop(s, tick, 0.7);
			if (ticked) draw(s, [[ox + 10.2, 11.6], [ox + 12.6, 14.6], [ox + 18.6, 6.4]], 1.3);
		});
	}
	save('ci-same-course-clipboard', finish(s, '0 0 52 36', [], marks));
}

// The git push spring, 26 x 20 a frame: at rest, then pressed down.
{
	const s = sheet(31401);
	let marks = '';
	for (const pressed of [false, true]) {
		const ox = pressed ? 26 : 0;
		const top = pressed ? 11 : 4;
		marks += part(s, () => {
			const base = box(ox + 2, 16.6, ox + 24, 19.6);
			tint(s, base, STEEL);
			loop(s, base, 0.9);
			const coil: P[] = [];
			const turns = 4;
			for (let i = 0; i <= turns * 2; i++) coil.push([ox + (i % 2 ? 19 : 7), 16.4 - ((16.4 - top - 2.4) * i) / (turns * 2)]);
			draw(s, coil, 1);
			const plate = roundRect(ox + 1.5, top, ox + 24.5, top + 2.6, 1);
			tint(s, plate, YELLOW);
			loop(s, plate, 1);
		});
	}
	save('ci-same-course-spring', finish(s, '0 0 52 20', [], marks));
}

// A level sign, 92 x 70: a board on two posts, the lettering is set over it.
function board(name: string, seed: number) {
	const s = sheet(seed);
	for (const x of [6, 86]) {
		draw(s, [[x - 1.4, 30], [x - 1.2, 69.6]], 1.1);
		draw(s, [[x + 1.4, 30], [x + 1.6, 69.6]], 1.1);
		shade(s, box(x - 1.2, 31, x + 1.4, 69), 0.3, 1.2);
	}
	const marks = part(s, () => {
		const face = roundRect(1.2, 1.2, 90.8, 31.8, 2.5);
		tint(s, face, CREAM, 0.4);
		loop(s, face, 1.3);
		loop(s, roundRect(3, 3, 89, 30, 1.6), 0.5);
		for (const x of [6, 86]) dot(s, x, 5.6, 0.6);
	});
	save(name, finish(s, '0 0 92 70', [], marks));
}
board('ci-same-course-sign', 31501);

// The merge gate, 44 x 66 a frame: shut, then swung open.
{
	const s = sheet(31601);
	let marks = '';
	for (const open of [false, true]) {
		const ox = open ? 44 : 0;
		marks += part(s, () => {
			for (const x of [2, 37]) {
				const post = box(ox + x, 4, ox + x + 5, 65.6);
				tint(s, post, KRAFT, 0.3);
				loop(s, post, 1.1);
				const cap: P[] = [[ox + x - 0.8, 4.4], [ox + x + 2.5, 0.6], [ox + x + 5.8, 4.4]];
				tint(s, cap, KRAFT, 0.3);
				loop(s, cap, 0.9);
			}
			const doors: P[][] = open
				? [[[ox + 7, 9], [ox + 13, 13], [ox + 13, 61], [ox + 7, 64.5]], [[ox + 37, 9], [ox + 31, 13], [ox + 31, 61], [ox + 37, 64.5]]]
				: [box(ox + 7.4, 10, ox + 21.8, 64), box(ox + 22.2, 10, ox + 36.6, 64)];
			for (const door of doors) {
				tint(s, door, KRAFT, 0.3);
				loop(s, door, 1.1);
			}
			if (!open) {
				for (const x of [12, 16.8, 27.2, 32]) draw(s, [[ox + x, 11], [ox + x + 0.2, 63]], 0.45);
				for (const y of [20, 52]) draw(s, [[ox + 7.6, y], [ox + 36.4, y + 0.2]], 1.3);
			} else {
				for (const [a, b] of [[7.2, 12.8], [36.8, 31.2]] as const) {
					for (const y of [21, 52]) draw(s, [[ox + a, y], [ox + b, y + 1.6]], 1.1);
					draw(s, [[ox + (a + b) / 2, 12], [ox + (a + b) / 2, 62]], 0.45);
				}
			}
		});
	}
	save('ci-same-course-gate', finish(s, '0 0 88 66', [], marks));
}

// A brass padlock, 10 x 13 a frame: locked, then open.
{
	const s = sheet(31701);
	let marks = '';
	for (const open of [false, true]) {
		const ox = open ? 10 : 0;
		marks += part(s, () => {
			const lift = open ? 2.6 : 0;
			draw(s, [[ox + 2.8, 6.4 - lift * (open ? 0.2 : 1)], ...arc(ox + 5, 5.2 - lift, 2.2, 3, 180, 360, 10), [ox + 7.2, 6.4 - lift]], 1);
			const body = roundRect(ox + 1, 6, ox + 9, 12.4, 1.2);
			tint(s, body, BRASS, 0.1, 0.2);
			loop(s, body, 1);
			dot(s, ox + 5, 8.6, 0.7);
			draw(s, [[ox + 5, 9], [ox + 5, 10.8]], 0.6);
		});
	}
	save('ci-same-course-lock', finish(s, '0 0 20 13', [], marks));
}

// The board's marks, 12 x 12 each, one file apiece so no wash bleeds into the next: an empty box, a tick, a cross, a dotted box for a job that did not run.
for (const kind of ['empty', 'tick', 'cross', 'none'] as const) {
	const s = sheet(31801 + kind.length);
	const square = roundRect(1.2, 1.2, 10.8, 10.8, 1.4);
	let marks = '';
	if (kind === 'none') {
		for (let t = 0; t < 4; t++)
			for (let d = 0; d < 3; d++) {
				const a = 2 + d * 3;
				const seg: [P, P] = t === 0 ? [[a, 1.4], [a + 1.6, 1.4]] : t === 1 ? [[10.6, a], [10.6, a + 1.6]] : t === 2 ? [[a, 10.6], [a + 1.6, 10.6]] : [[1.4, a], [1.4, a + 1.6]];
				draw(s, seg, 0.6);
			}
	} else if (kind === 'empty') loop(s, square, 0.8);
	else
		marks = part(s, () => {
			tint(s, square, kind === 'tick' ? GREEN : BUG, 0.1, 0.2);
			loop(s, square, 0.8);
			if (kind === 'tick') draw(s, [[3.4, 6.2], [5.2, 8.4], [8.8, 3.6]], 1.2);
			else {
				draw(s, [[3.4, 3.4], [8.6, 8.6]], 0.9);
				draw(s, [[8.6, 3.4], [3.4, 8.6]], 0.9);
			}
		});
	save(`ci-same-course-mark-${kind}`, finish(s, '0 0 12 12', [], marks));
}

// The HUD's two row icons, 16 x 12 each: home, then GitHub's cloud.
{
	const s = sheet(31901);
	const house: P[] = [[2, 6], [8, 1.2], [14, 6], [12.6, 6], [12.6, 11], [3.4, 11], [3.4, 6]];
	const cloud: P[] = [...arc(21.5, 8, 3, 3, 90, 270, 8), ...arc(25.5, 5, 3.6, 3.6, 180, 360, 10), ...arc(29.6, 7.4, 2.8, 3.2, 270, 450, 8)];
	const marks = part(s, () => {
		tint(s, house, YELLOW, 0.3);
		loop(s, house, 0.9);
		loop(s, box(6.8, 7.4, 9.2, 11), 0.6);
		tint(s, cloud, SKY, 0.3);
		loop(s, cloud, 0.9);
	});
	save('ci-same-course-where', finish(s, '0 0 32 12', [], marks));
}

// Home: the course runs along a desk, four screens of 200 x 100: the desk top at y 78, its front below, and on the wall a window, a pinboard, a lamp and a shelf.
{
	const s = sheet(32001);
	const W = 800;
	const top: P[] = [[0, 78], [W, 78.4]];
	draw(s, [[0, 66], [W, 66.2]], 0.5);
	draw(s, [[0, 68.4], [W, 68.6]], 0.3);
	const marks = part(s, () => {
		const desk = box(0, 78, W, 100);
		tint(s, desk, '#d9b384', 0.1, 0.2);
		draw(s, [[0, 84], [W, 84.3]], 1);
		for (let x = 6; x < W; x += 23) draw(s, [[x, 80.4], [x + 11 + (x % 7), 80.6]], 0.35);
		for (let x = 0; x < W; x += 100) {
			loop(s, box(x + 8, 87, x + 92, 98), 0.7);
			loop(s, roundRect(x + 44, 91, x + 56, 93.6, 1.2), 0.6);
		}
		// screen 0: a window with the moon over the roofs outside
		const glass = box(108, 6, 168, 42);
		tint(s, glass, '#a9cdea', 0.1, 0.2);
		loop(s, box(105, 3, 171, 45), 1.1);
		loop(s, glass, 0.8);
		draw(s, [[138, 6], [138, 42]], 0.8);
		draw(s, [[108, 24], [168, 24]], 0.8);
		const moon: P[] = [...arc(156, 13, 3.6, 3.6, 60, 300, 12), ...arc(158, 13, 2.8, 3, 280, 80, 10)];
		tint(s, moon, '#f6e7b0', 0.05, 0.1);
		loop(s, moon, 0.5);
		draw(s, [[108, 38], [118, 32], [126, 36], [134, 30], [142, 35], [152, 31], [168, 37]], 0.6);
		// screen 1: a pinboard with notes
		const cork = box(310, 8, 370, 46);
		tint(s, cork, '#d9b48c', 0.1, 0.2);
		loop(s, cork, 1);
		for (const [x, y, c] of [[316, 13, YELLOW], [338, 11, PINK], [352, 26, '#a9cdea'], [322, 30, '#b7dccb']] as [number, number, string][]) {
			const note = box(x, y, x + 13, y + 12);
			tint(s, note, c, 0.05, 0.1);
			loop(s, note, 0.6);
			for (const ly of [y + 4, y + 7.4]) draw(s, [[x + 2.4, ly], [x + 10, ly]], 0.3);
			dot(s, x + 6.5, y + 1.4, 0.6);
		}
		// screen 2: a desk lamp on a shelf bracket
		loop(s, box(498, 30, 552, 33.4), 0.8);
		for (const x of [502, 548]) draw(s, [[x, 33.4], [x, 38]], 0.8);
		const shade_: P[] = [[512, 12], [530, 12], [536, 24], [506, 24]];
		tint(s, shade_, '#7fb0d8', 0.1, 0.2);
		loop(s, shade_, 0.9);
		draw(s, [[521, 4], [521, 12]], 0.7);
		for (const bx of [536, 542]) {
			const spine = box(bx, 18, bx + 5, 30);
			tint(s, spine, bx === 536 ? BUG : '#f2d38a', 0.05, 0.1);
			loop(s, spine, 0.5);
		}
		// screen 3: a plant in a pot on the wall shelf
		loop(s, box(700, 36, 760, 39.4), 0.8);
		const pot: P[] = [[722, 25], [738, 25], [736, 36], [724, 36]];
		tint(s, pot, '#e8735e', 0.1, 0.2);
		loop(s, pot, 0.8);
		for (const [dx, dy] of [[-8, -10], [0, -14], [7, -9]] as const) draw(s, [[730, 25], [730 + dx / 2, 25 + dy / 2 - 1], [730 + dx, 25 + dy]], 0.7);
	});
	draw(s, top, 1.4);
	save('ci-same-course-home', finish(s, `0 0 ${W} 100`, [], marks));
}

// GitHub: a cloud bank the same course stands on, small clouds in the sky, five screens of 200 x 100.
{
	const s = sheet(32101);
	const W = 1000;
	const top: P[] = [];
	for (let x = 0; x < W; x += 12) top.push(...arc(x + 6, 79.5, 6, 3.2, 180, 360, 6));
	const bank: P[] = [[0, 100], ...top, [W, 100]];
	for (const [x, y] of [[40, 16], [150, 30], [290, 12], [420, 26], [560, 14], [700, 28], [830, 12], [960, 24]] as const) {
		const puff: P[] = [...arc(x, y, 5, 3.4, 90, 270, 6), ...arc(x + 6, y - 2.4, 5, 4.4, 180, 360, 8), ...arc(x + 13, y, 4, 3.4, 270, 450, 6)];
		loop(s, puff, 0.6);
	}
	const marks = part(s, () => {
		tint(s, bank, SKY, 0.2);
		draw(s, top, 1.2);
		for (let x = 20; x < W; x += 47) draw(s, arc(x, 91, 7, 2.4, 200, 340, 8), 0.5);
		shade(s, box(0, 93, W, 100), -0.4, 2.4);
	});
	save('ci-same-course-cloud', finish(s, `0 0 ${W} 100`, [], marks));
}

// The game's frame, 200 x 130: a rounded ink border round the whole course and the rule under the board.
{
	const s = sheet(32201);
	loop(s, roundRect(1.2, 1.2, 198.8, 128.8, 5), 1.4);
	draw(s, [[1.6, 30], [198.4, 30.2]], 0.9);
	save('ci-same-course-frame', finish(s, '0 0 200 130', []));
}

// The touch controls: two arrow keys and the jump button, 24 x 24 and 28 x 28 a frame: up, then pressed.
{
	const s = sheet(32401);
	let marks = '';
	for (const down of [false, true]) {
		const ox = down ? 24 : 0;
		const sink = down ? 1.2 : 0;
		marks += part(s, () => {
			if (!down) shade(s, roundRect(ox + 2, 4, ox + 22.6, 23.4, 4), -0.6, 1.4);
			const key = roundRect(ox + 1.4, 1.4 + sink, ox + 21.4, 21.4 + sink, 4);
			tint(s, key, CREAM, 0.15, 0.3);
			loop(s, key, 1.2);
			const arrow: P[] = [[ox + 7, 11.4 + sink], [ox + 14.4, 6 + sink], [ox + 14.4, 16.8 + sink]];
			tint(s, arrow, '#4a4038', 0.1);
			loop(s, arrow, 0.9);
		});
	}
	save('ci-same-course-arrow', finish(s, '0 0 48 24', [], marks));
}
{
	const s = sheet(32501);
	let marks = '';
	for (const down of [false, true]) {
		const ox = down ? 28 : 0;
		const sink = down ? 1.4 : 0;
		marks += part(s, () => {
			if (!down) shade(s, ellipse(ox + 14.6, 15.6, 12.4, 12.4, 24), -0.6, 1.4);
			const cap = ellipse(ox + 13.6, 13.6 + sink, 12, 12, 28);
			tint(s, cap, PINK, 0.15, 0.3);
			loop(s, cap, 1.3);
			const chevron: P[] = [[ox + 6.6, 17 + sink], [ox + 13.6, 8.4 + sink], [ox + 20.6, 17 + sink], [ox + 17.6, 17 + sink], [ox + 13.6, 12.6 + sink], [ox + 9.6, 17 + sink]];
			tint(s, chevron, '#4a4038', 0.05, 0.1);
			loop(s, chevron, 0.7);
		});
	}
	save('ci-same-course-a', finish(s, '0 0 56 28', [], marks));
}
// The restart button, 16 x 16 a frame: a round arrow on a cream disc, up then pressed.
{
	const s = sheet(32601);
	let marks = '';
	for (const down of [false, true]) {
		const ox = down ? 16 : 0;
		const sink = down ? 0.8 : 0;
		marks += part(s, () => {
			const disc = ellipse(ox + 8, 8 + sink, 6.6, 6.6, 22);
			tint(s, disc, CREAM, 0.1, 0.2);
			loop(s, disc, 0.9);
			draw(s, arc(ox + 8, 8 + sink, 3.4, 3.4, -60, 220, 12), 0.8);
			const head: P[] = [[ox + 9.4, 3.2 + sink], [ox + 11.6, 5.4 + sink], [ox + 8.6, 6.4 + sink]];
			tint(s, head, '#4a4038', 0.05, 0.1);
			loop(s, head, 0.5);
		});
	}
	save('ci-same-course-restart', finish(s, '0 0 32 16', [], marks));
}

// A small cream plate for short lettering, 40 x 12: the spring's label and the main sign.
{
	const s = sheet(32701);
	const marks = part(s, () => {
		const plate = roundRect(1, 1, 39, 11, 2);
		tint(s, plate, CREAM, 0.2);
		loop(s, plate, 0.9);
	});
	save('ci-same-course-pill-plate', finish(s, '0 0 40 12', [], marks));
}
