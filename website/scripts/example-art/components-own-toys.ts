// The nursery for the Components "each use keeps its own state" take: three tin wind-up toys (a robot, a mouse and a frog) in two walking poses each, the pink key that winds them with its "wind me" arrow, wooden letter blocks they walk into, the floorboards, the wall with its skirting and mouse hole, and the paper tag each toy carries.
import { PINK, YELLOW, arc, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const TIN = '#c9c4ba';
const WOOD = '#e2b47c';
const PAPER = '#fbf6ea';

const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly.map(([x, y]): P => [x + 0.3, y - 0.2]), true)}"/>`);
const move = (pts: P[], [ox, oy]: P): P[] => pts.map(([x, y]): P => [x + ox, y + oy]);

// One toy frame is 72 x 72, facing right, feet on y 66; frame 1 is mid-stride.
type Kind = 'robot' | 'mouse' | 'frog';
const KINDS: Kind[] = ['robot', 'mouse', 'frog'];

function robot(s: Sheet, o: P, stride: number, paper: P[][]): string {
	const at = (pts: P[]) => move(pts, o);
	const head = roundRect(24, 8, 50, 28, 3);
	const body = roundRect(20, 28, 54, 52, 3);
	const panel = roundRect(36, 33, 50, 45, 2);
	const swing = stride ? -8 : 8;
	const legs = [
		roundRect(26 + (stride ? 4 : -2), 52, 34 + (stride ? 4 : -2), 63 - (stride ? 0 : 2), 1.5),
		roundRect(40 + (stride ? -4 : 2), 52, 48 + (stride ? -4 : 2), 63 - (stride ? 2 : 0), 1.5),
	];
	const feet = legs.map((leg) => roundRect(leg[0]![0] - 6.5, leg[10]![1] - 0.5, leg[0]![0] + 2, leg[10]![1] + 3.5, 1.5));
	const arm: P[] = [[34, 31], [38, 31], [40 + swing, 46], [36 + swing, 47]];
	const visor = ellipse(44, 17, 4.6, 4.6, 16);
	for (const part of [head, body, ...legs, ...feet, arm]) paper.push(at(part));
	for (const part of [head, body, ...legs]) tint(s, at(part), BLUE);
	tint(s, at(panel), RED);
	tint(s, at(visor), YELLOW);
	for (const foot of feet) tint(s, at(foot), RED);
	tint(s, at(arm), BLUE);
	const ball = ellipse(37, 1.5, 2.4, 2.4, 10);
	paper.push(at(ball));
	tint(s, at(ball), RED);
	return onAccent(s, () => {
		for (const part of [...legs, ...feet]) loop(s, at(part), 1.1);
		loop(s, at(body), 1.4);
		loop(s, at(head), 1.4);
		loop(s, at(panel), 1);
		for (const [x, y] of [[40, 38], [46, 38]] as P[]) loop(s, at(ellipse(x, y, 2, 2, 10)), 0.7);
		draw(s, at([[39, 42], [47, 42]]), 0.6);
		loop(s, at(visor), 1);
		dot(s, o[0] + 45.5, o[1] + 17, 1.4);
		for (let x = 30; x < 42; x += 2.6) draw(s, at([[x, 22], [x, 25.5]]), 0.5);
		for (const [x, y] of [[23, 31], [51, 31], [23, 49], [51, 49], [27, 11], [47, 25]] as P[]) dot(s, o[0] + x, o[1] + y, 0.6);
		draw(s, at([[37, 8], [37, 3.6]]), 0.9);
		loop(s, at(ball), 0.7);
		loop(s, at(arm), 1.1);
		loop(s, at(ellipse(38 + swing, 48, 2.6, 2.2, 10)), 0.9);
		shade(s, at(roundRect(24, 46, 52, 51, 2)), -0.9, 1.6);
	});
}

function mouse(s: Sheet, o: P, stride: number, paper: P[][]): string {
	const at = (pts: P[]) => move(pts, o);
	const body: P[] = [[14, 60], [14, 48], [22, 36], [36, 31], [50, 33], [60, 40], [68, 50], [70, 53], [64, 57], [52, 60]];
	const ear = ellipse(48, 28, 7, 8, 18);
	const inner = ellipse(48.5, 28.5, 4, 5, 14);
	const tail: P[] = [[14, 54], [6, 52], [3, 44], [8, 39], [13, 42], [10, 46]];
	paper.push(at(body), at(ear));
	tint(s, at(body), TIN);
	tint(s, at(ear), TIN);
	tint(s, at(inner), PINK);
	const nose = ellipse(70, 52.5, 1.8, 1.6, 10);
	tint(s, at(nose), PINK);
	const marks = onAccent(s, () => {
		loop(s, at(body), 1.4);
		loop(s, at(ear), 1.1);
		loop(s, at(inner), 0.6);
		loop(s, at(nose), 0.6);
		dot(s, o[0] + 58, o[1] + 44, 1.3);
		for (const dy of [-2, 0.5, 3]) draw(s, at([[64, 51], [74, 51 + dy * 1.4]]), 0.4);
		draw(s, at([[30, 36], [32, 56]]), 0.6);
		for (const x of [22, 40]) dot(s, o[0] + x, o[1] + 50, 0.6);
		shade(s, at([[20, 56], [56, 56], [52, 59.5], [16, 59.5]]), -0.9, 1.5);
	});
	draw(s, at(tail), 1.1);
	// Little feet under the skirt of tin, pattering.
	for (const [x, lift] of [[26, stride ? 2 : 0], [36, stride ? 0 : 2], [50, stride ? 2 : 0], [58, stride ? 0 : 2]] as P[]) {
		const foot = roundRect(x - 3, 59 - lift, x + 3, 63 - lift, 1.4);
		paper.push(at(foot));
		loop(s, at(foot), 0.9);
	}
	return marks;
}

function frog(s: Sheet, o: P, stride: number, paper: P[][]): string {
	const lift = stride ? -9 : 0;
	const at = (pts: P[]) => move(pts, o);
	const up = (pts: P[]) => at(pts.map(([x, y]): P => [x, y + lift]));
	const body: P[] = [[16, 56], [18, 44], [28, 36], [42, 33], [52, 34], [62, 40], [68, 48], [66, 54], [56, 58], [30, 60]];
	const belly: P[] = [[46, 57], [58, 55], [66, 52], [60, 58], [48, 59]];
	const eyes = [ellipse(54, 31, 6.4, 6, 18), ellipse(44, 31.5, 4.6, 4.4, 14)];
	const thigh: P[] = stride
		? [[20, 48], [32, 50], [22, 62 - lift], [10, 66 - lift], [6, 63 - lift], [14, 58 - lift]]
		: [[14, 46], [32, 44], [36, 56], [30, 62], [14, 62], [11, 54]];
	const foot: P[] = stride ? [[10, 66 - lift], [2, 67 - lift], [4, 64 - lift], [1, 61 - lift]] : [[28, 62], [18, 66], [34, 66]];
	const front: P[] = [[54, 52], [60, 52], [62, 64 - lift], [56, 64 - lift]];
	const toes: P[] = [[52, 66 - lift], [56, 64 - lift], [60, 66 - lift], [62, 64 - lift], [66, 66 - lift]];
	const parts = [up(thigh), up(body), ...eyes.map(up), up(front)];
	for (const part of parts) paper.push(part);
	for (const part of parts) tint(s, part, GREEN);
	tint(s, up(belly), YELLOW);
	return onAccent(s, () => {
		loop(s, up(thigh), 1.2);
		draw(s, up(foot), 1);
		loop(s, up(body), 1.4);
		loop(s, up(front), 1.1);
		draw(s, up(toes), 0.9);
		for (const eye of eyes) loop(s, up(eye), 1.1);
		dot(s, o[0] + 55.5, o[1] + 31 + lift, 2);
		dot(s, o[0] + 45, o[1] + 31.5 + lift, 1.2);
		draw(s, up([[46, 43], [56, 46], [64, 45], [68, 47]]), 1);
		dot(s, o[0] + 65, o[1] + 41 + lift, 0.6);
		for (const [x, y] of [[30, 42], [38, 39], [36, 48]] as P[]) loop(s, up(ellipse(x, y, 2, 1.6, 10)), 0.6);
		draw(s, up([[18, 50], [40, 52]]), 0.5);
	});
}

function toys(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	let marks = '';
	KINDS.forEach((kind, row) => {
		for (const stride of [0, 1]) {
			const o: P = [stride * 72, row * 72];
			const shadow = ellipse(o[0] + 38, o[1] + 67, 26, 2.6, 20);
			shade(s, shadow, 0, 1.4);
			if (kind === 'robot') marks += robot(s, o, stride, paper);
			if (kind === 'mouse') marks += mouse(s, o, stride, paper);
			if (kind === 'frog') marks += frog(s, o, stride, paper);
		}
	});
	return finish(s, '0 0 144 216', paper, marks);
}

// The key, 40 x 40 round its centre: a soft pink bow of two round wings either side of the hub, the part the reader turns.
const SOFT_PINK = '#f8c8d8';

function key(): string {
	const s = sheet(8201);
	const bow: P[] = [...arc(30.5, 20, 8.5, 10.5, -145, 145, 24), ...arc(9.5, 20, 8.5, 10.5, 35, 325, 24)];
	const hub = ellipse(20, 20, 4, 4, 14);
	tint(s, bow, SOFT_PINK);
	tint(s, hub, SOFT_PINK);
	const marks = onAccent(s, () => {
		loop(s, bow, 1.4);
		for (const x of [9, 31]) loop(s, ellipse(x, 20, 2.6, 4.2, 12), 0.9);
		loop(s, hub, 1.1);
		dot(s, 20, 20, 1.2);
	});
	return finish(s, '0 0 40 40', [bow, hub], marks);
}

// The pencil arrow by the robot's key, 60 x 40: a thin clockwise curve up the left of a key whose centre is at 56, 24.
function wind(): string {
	const s = sheet(8251);
	const curve = arc(56, 24, 18, 18, 172, 240, 12);
	draw(s, curve, 0.7);
	const [tx, ty] = curve[curve.length - 1]!;
	const a = (240 * Math.PI) / 180;
	const [dx, dy] = [-Math.sin(a), Math.cos(a)];
	for (const side of [-1, 1]) {
		const t = side * 0.6;
		const [bx, by] = [dx * Math.cos(t) - dy * Math.sin(t), dx * Math.sin(t) + dy * Math.cos(t)];
		draw(s, [[tx - bx * 3.6, ty - by * 3.6], [tx, ty]], 0.7);
	}
	return svg(s, '0 0 60 40').replace('.i{fill:#2d2a24}', '.i{fill:#8a8478}').replace('.i{fill:#ebe2cc}', '.i{fill:#9d9688}');
}

// The wooden letter blocks the toys walk into, 24 x 24 each: A, B and C.
const LETTERS: P[][][] = [
	[[[-2.6, 3], [0, -3.4], [2.6, 3]], [[-1.4, 0.8], [1.4, 0.8]]],
	[[[-1.8, 3], [-1.8, -3], [1, -3], [1.8, -1.8], [0.6, -0.2], [-1.8, -0.2]], [[0.6, -0.2], [2, 1.2], [1.2, 3], [-1.8, 3]]],
	[[[2.2, -2.4], [0.4, -3.2], [-1.8, -2], [-2.2, 0.6], [-1, 2.8], [1, 3.2], [2.4, 2.2]]],
];
const INKS = [RED, BLUE, GREEN];

function blocks(): string {
	const s = sheet(8301);
	const paper: P[][] = [];
	let marks = '';
	LETTERS.forEach((letter, i) => {
		const o: P = [i * 24, 0];
		const front = box(2, 7, 18, 23);
		const top: P[] = [[2, 7], [6, 3], [22, 3], [18, 7]];
		const side: P[] = [[18, 7], [22, 3], [22, 19], [18, 23]];
		for (const face of [front, top, side]) {
			paper.push(move(face, o));
			tint(s, move(face, o), WOOD);
		}
		const plate = box(4.5, 9.5, 15.5, 20.5);
		tint(s, move(plate, o), INKS[i]!);
		marks += onAccent(s, () => {
			for (const face of [front, top, side]) loop(s, move(face, o), 1.1);
			loop(s, move(plate, o), 0.6);
			for (const stroke of letter) draw(s, move(stroke.map(([x, y]): P => [10 + x * 1.2, 15 + y * 1.2]), o), 1);
			shade(s, move(side, o), -0.4, 1.4);
		});
	});
	return finish(s, '0 0 72 24', paper, marks);
}

// One lane of floorboards, 200 x 80: three boards with their grain and nails.
function lane(): string {
	const s = sheet(8401);
	for (const y of [0, 27, 54]) {
		draw(s, [[0, y + 26.5], [200, y + 26.6]], 0.9);
		for (const [x0, len] of [[12, 40], [70, 54], [140, 46]] as P[]) draw(s, [[x0 + (y % 7), y + 9 + (x0 % 5)], [x0 + len * 0.5, y + 8 + (x0 % 5)], [x0 + len, y + 10 + (x0 % 5)]], 0.35);
		for (const x of y === 27 ? [96] : [44, 168]) {
			draw(s, [[x, y + 1], [x, y + 26]], 0.7);
			for (const dy of [5, 21]) dot(s, x + 3, y + dy, 0.6);
		}
	}
	return finish(s, '0 0 200 80', []);
}

// The wall above the floor, 200 x 46: wallpaper of small stars, the skirting board and a mouse hole in it.
function wall(): string {
	const s = sheet(8501);
	for (let x = 10; x < 200; x += 22)
		for (const y of [6, 22]) {
			const cx = x + (y === 22 ? 11 : 0);
			for (let k = 0; k < 5; k++) {
				const a = (k * 144 - 90) * (Math.PI / 180);
				const b = ((k + 1) * 144 - 90) * (Math.PI / 180);
				draw(s, [[cx + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4], [cx + Math.cos(b) * 2.4, y + Math.sin(b) * 2.4]], 0.4);
			}
		}
	draw(s, [[0, 34], [200, 34.3]], 1.2);
	draw(s, [[0, 37], [200, 37]], 0.6);
	draw(s, [[0, 46], [200, 46]], 1.4);
	const hole: P[] = [[150, 46], ...arc(158, 46, 8, 9, 180, 360, 14), [166, 46]];
	loop(s, hole, 1.1);
	shade(s, box(0, 38, 200, 45), -0.4, 3.2);
	return finish(s, '0 0 200 46', [], '', [hole]);
}

// The paper tag each toy wears, 50 x 14, a hole at its left end for the string.
function tag(): string {
	const s = sheet(8601);
	const card: P[] = [[6, 1], [49, 1], [49, 13], [6, 13], [1, 7]];
	tint(s, card, PAPER);
	const marks = onAccent(s, () => {
		loop(s, card, 0.9);
		loop(s, ellipse(5.5, 7, 1.3, 1.3, 10), 0.5);
	});
	return finish(s, '0 0 50 14', [card], marks);
}

write('cp-toys-toys', toys());
write('cp-toys-key', key());
write('cp-toys-wind', wind());
write('cp-toys-blocks', blocks());
write('cp-toys-lane', lane());
write('cp-toys-wall', wall());
write('cp-toys-tag', tag());
