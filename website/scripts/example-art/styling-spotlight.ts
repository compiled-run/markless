// The spotlight for the Styling "send a number to your CSS" take: a small theatre, a lamp on the lighting bar, and three made-up performers, each in the dark and in the light.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The theatre is 240 x 300: the floor's back edge at y 226, its front edge at y 266; performers stand with their feet at y 250.
const BACK = 226;
const EDGE = 266;

function theatre(): string {
	const s = sheet(9101);
	const marks: string[] = [];

	// The painted backdrop: hills, and a paper moon on a string.
	draw(s, [[26, 196], [60, 178], [96, 188], [140, 170], [182, 186], [214, 176]], 1.1);
	draw(s, [[26, 212], [76, 200], [124, 208], [170, 196], [214, 204]], 0.9);
	shade(s, [[26, 198], [60, 180], [96, 190], [140, 172], [182, 188], [214, 178], [214, BACK], [26, BACK]], -0.9, 4.2);
	draw(s, [[172, 34], [172, 62]], 0.7);
	const moon: P[] = [...arc(172, 76, 13, 13, 60, 300, 16), ...arc(178, 74, 10, 12, 255, 115, 12)];
	dab(s, moon, YELLOW);
	marks.push(onAccent(s, () => loop(s, moon, 1.3)));
	for (const [x, y] of [[60, 70], [104, 96], [140, 60], [210, 120], [44, 132]] as P[]) {
		draw(s, [[x - 2.5, y], [x + 2.5, y]], 0.8);
		draw(s, [[x, y - 2.5], [x, y + 2.5]], 0.8);
	}

	// The stage floor: boards running to the front edge, and the footlights.
	draw(s, [[26, BACK], [214, BACK]], 1.4);
	draw(s, [[0, EDGE], [240, EDGE]], 1.8);
	for (let i = 0; i <= 8; i++) {
		const x = 26 + i * 23.5;
		draw(s, [[x, BACK], [x + (x - 120) * 0.25, EDGE]], 0.6);
	}
	for (const y of [240, 254]) draw(s, [[18, y], [222, y]], 0.5);
	for (const x of [40, 80, 120, 160, 200]) {
		const cap = arc(x, EDGE, 7, 5, 180, 360, 10);
		dab(s, cap, YELLOW);
		marks.push(onAccent(s, () => loop(s, cap, 1.1)));
	}
	shade(s, box(0, EDGE + 1, 240, 300), -0.9, 3.2);
	draw(s, [[0, EDGE + 8], [240, EDGE + 8]], 0.7);

	// The curtains each side, gathered, and the scalloped top.
	for (const side of [-1, 1]) {
		const x0 = side < 0 ? 0 : 240;
		const inner = side < 0 ? 26 : 214;
		const curtain: P[] = [[x0, 0], [inner, 0], [inner + side * -2, 120], [inner + side * 6, 190], [inner + side * -4, EDGE], [x0, EDGE]];
		dab(s, curtain, RED);
		marks.push(onAccent(s, () => {
			loop(s, curtain, 1.5);
			for (const k of [0.3, 0.6]) draw(s, [[x0 + (inner - x0) * k, 6], [x0 + (inner - x0) * k + side * 2, 140], [x0 + (inner - x0) * k - side * 3, EDGE - 4]], 0.8);
		}));
	}
	const valance: P[] = [[0, 0], [240, 0], [240, 22], ...Array.from({ length: 13 }, (_, i): P => [240 - i * 20, i % 2 ? 28 : 22]), [0, 22]];
	dab(s, valance, RED);
	marks.push(onAccent(s, () => {
		loop(s, valance, 1.5);
		for (let x = 10; x < 240; x += 20) draw(s, [[x, 4], [x, 20]], 0.6);
	}));

	// The lighting bar the lamp runs along.
	const bar: P[] = [[14, 33], [226, 33], [226, 38], [14, 38]];
	loop(s, bar, 1.4);
	shade(s, bar, -0.3, 2);
	for (const x of [14, 226]) draw(s, [[x, 22], [x, 33]], 1.1);

	return finish(s, '0 0 240 300', [box(26, 0, 214, EDGE)], marks.join(''));
}

// The lamp, 30 x 34, hanging from the bar by its clamp, its lens facing down.
function lamp(): string {
	const s = sheet(9201);
	loop(s, roundRect(11, 0, 19, 6, 1.5), 1.2);
	draw(s, [[6, 14], [6, 8], [24, 8], [24, 14]], 1.4);
	const body: P[] = [[8, 10], [22, 10], [24, 26], [6, 26]];
	loop(s, body, 1.6);
	shade(s, body, -0.9, 1.6);
	const lens = ellipse(15, 28, 9.5, 3.6, 18);
	dab(s, lens, YELLOW);
	const marks = onAccent(s, () => loop(s, lens, 1.3));
	return finish(s, '0 0 30 34', [body, roundRect(11, 0, 19, 6, 1.5)], marks);
}

// One performer's frame, 60 x 130; the feet at y 124.
type Pose = 'dark' | 'lit';

function body(s: Sheet, x: number, y: number) {
	draw(s, [[x - 4, y + 44], [x - 4, y + 48]], 1.2);
	draw(s, [[x + 4, y + 44], [x + 4, y + 48]], 1.2);
}

function mime(s: Sheet, x: number, y: number, pose: Pose) {
	const face = ellipse(x, y + 32, 11, 13, 28);
	loop(s, face, 1.5);
	const beret = ellipse(x + 2, y + 20, 13, 4.5, 20);
	loop(s, beret, 1.4);
	shade(s, beret, 0.5, 1.4);
	draw(s, [[x + 2, y + 15.5], [x + 3, y + 12]], 1.2);
	const lit = pose === 'lit';
	for (const side of [-1, 1]) {
		dot(s, x + side * 4.5, y + 30, 1.4);
		draw(s, [[x + side * 4.5, y + (lit ? 22.5 : 25)], [x + side * 4.5, y + (lit ? 26.5 : 27)]], 0.9);
	}
	if (lit) loop(s, ellipse(x, y + 39, 3, 3.6, 12), 1.2);
	else draw(s, [[x - 4, y + 39], [x + 4, y + 39]], 1.2);
	body(s, x, y);
	const shirt: P[] = [[x - 13, y + 50], [x + 13, y + 50], [x + 12, y + 86], [x - 12, y + 86]];
	loop(s, shirt, 1.5);
	for (let k = y + 56; k < y + 86; k += 6) draw(s, [[x - 12, k], [x + 12, k]], 1.6);
	const legs: P[] = [[x - 12, y + 86], [x + 12, y + 86], [x + 10, y + 122], [x + 2, y + 122], [x, y + 96], [x - 2, y + 122], [x - 10, y + 122]];
	loop(s, legs, 1.4);
	shade(s, legs, -0.9, 1.6);
	for (const side of [-1, 1]) {
		draw(s, [[x + side * 7, y + 50], [x + side * 7, y + 86]], 0.9);
		loop(s, ellipse(x + side * 7, y + 124, 6, 2.5, 12), 1.3);
		const shoulder: P = [x + side * 13, y + 52];
		const hand: P = lit ? [x + side * 22, y + 34] : [x + side * 15, y + 84];
		const elbow: P = lit ? [x + side * 24, y + 54] : [x + side * 16, y + 68];
		draw(s, [shoulder, elbow, hand], 1.5);
		if (lit) {
			const palm: P[] = [[hand[0] - 3.5, hand[1] - 9], [hand[0] + 3.5, hand[1] - 9], [hand[0] + 3.5, hand[1] + 2], [hand[0] - 3.5, hand[1] + 2]];
			loop(s, palm, 1.3);
			for (const k of [-4, 0, 4]) draw(s, [[hand[0] + side * 6, hand[1] - 4 + k], [hand[0] + side * 9, hand[1] - 4 + k]], 0.7);
		} else loop(s, ellipse(hand[0], hand[1] + 3, 3.5, 4, 12), 1.3);
	}
}

function juggler(s: Sheet, x: number, y: number, pose: Pose, marks: string[]) {
	const lit = pose === 'lit';
	const face = ellipse(x, y + 32, 11, 13, 28);
	loop(s, face, 1.5);
	for (let i = 0; i < 7; i++) {
		const a = 190 + i * 26.5;
		loop(s, ellipse(x + Math.cos((a * Math.PI) / 180) * 12, y + 28 + Math.sin((a * Math.PI) / 180) * 13, 4.5, 4, 10), 1);
	}
	for (const side of [-1, 1]) dot(s, x + side * 4.5, y + 31, 1.4);
	if (lit) draw(s, arc(x, y + 36, 6, 5, 20, 160, 8), 1.3);
	else draw(s, [[x - 4, y + 40], [x + 4, y + 39]], 1.2);
	body(s, x, y);
	const vest: P[] = [[x - 13, y + 50], [x + 13, y + 50], [x + 12, y + 86], [x - 12, y + 86]];
	dab(s, vest, GREEN);
	marks.push(onAccent(s, () => {
		loop(s, vest, 1.5);
		draw(s, [[x, y + 52], [x, y + 86]], 0.8);
		for (const k of [60, 70, 80]) dot(s, x + 3, y + k, 1);
	}));
	const legs: P[] = [[x - 12, y + 86], [x + 12, y + 86], [x + 10, y + 122], [x + 2, y + 122], [x, y + 96], [x - 2, y + 122], [x - 10, y + 122]];
	loop(s, legs, 1.4);
	for (let k = y + 92; k < y + 120; k += 5) draw(s, [[x - 10, k], [x + 10, k + 1]], 0.7);
	const balls: [P, string][] = lit
		? [[[x - 16, y + 8], YELLOW], [[x, y + 2], PINK], [[x + 16, y + 8], BLUE]]
		: [[[x - 17, y + 88], YELLOW], [[x + 17, y + 88], PINK], [[x + 22, y + 120], BLUE]];
	for (const side of [-1, 1]) {
		loop(s, ellipse(x + side * 6, y + 124, 6, 2.5, 12), 1.3);
		const shoulder: P = [x + side * 13, y + 52];
		const hand: P = lit ? [x + side * 20, y + 40] : [x + side * 17, y + 82];
		const elbow: P = lit ? [x + side * 22, y + 62] : [x + side * 17, y + 68];
		draw(s, [shoulder, elbow, hand], 1.5);
	}
	if (lit) draw(s, arc(x, y + 22, 18, 16, 205, 335, 14), 0.6);
	for (const [[bx, by], colour] of balls) {
		const ball = ellipse(bx, by, 5, 5, 14);
		dab(s, ball, colour);
		marks.push(onAccent(s, () => loop(s, ball, 1.2)));
	}
}

function singer(s: Sheet, x: number, y: number, pose: Pose, marks: string[]) {
	const lit = pose === 'lit';
	const face = ellipse(x, y + 32, 11, 13, 28);
	loop(s, face, 1.5);
	const hair: P[] = [...arc(x, y + 30, 12, 14, 190, 350, 14), [x + 9, y + 22], [x - 4, y + 18], [x - 11, y + 26]];
	loop(s, hair, 1.3);
	shade(s, hair, 1.2, 1.5);
	for (const side of [-1, 1]) {
		if (lit) {
			loop(s, ellipse(x + side * 4.5, y + 31, 3.2, 3.8, 12), 1);
			dot(s, x + side * 4.5, y + 31.5, 1.1);
		} else draw(s, arc(x + side * 4.5, y + 30, 3, 2, 200, 340, 6), 1.1);
	}
	if (lit) draw(s, [[x - 5, y + 40], [x - 2.5, y + 38.5], [x, y + 40], [x + 2.5, y + 38.5], [x + 5, y + 40]], 1.1);
	else loop(s, ellipse(x, y + 39, 2.6, 3, 10), 1.1);
	body(s, x, y);
	const jacket: P[] = [[x - 14, y + 50], [x + 14, y + 50], [x + 13, y + 88], [x - 13, y + 88]];
	loop(s, jacket, 1.5);
	shade(s, [[x - 14, y + 50], [x - 3, y + 50], [x - 3, y + 88], [x - 13, y + 88]], -0.9, 1.6);
	shade(s, [[x + 3, y + 50], [x + 14, y + 50], [x + 13, y + 88], [x + 3, y + 88]], -0.9, 1.6);
	const tie: P[] = [[x - 5, y + 49], [x, y + 51.5], [x + 5, y + 49], [x + 5, y + 55], [x, y + 52.5], [x - 5, y + 55]];
	dab(s, tie, PINK);
	marks.push(onAccent(s, () => loop(s, tie, 1)));
	const knees = lit ? 3 : 0;
	for (const side of [-1, 1]) {
		draw(s, [[x + side * 7, y + 88], [x + side * (5 - knees), y + 106], [x + side * 8, y + 122]], 1.5);
		draw(s, [[x + side * 1.5, y + 88], [x + side * (1 - knees * 0.3), y + 106], [x + side * 2, y + 122]], 1.2);
		loop(s, ellipse(x + side * 7, y + 124, 6, 2.5, 12), 1.3);
	}
	// The microphone on its stand, in front of him.
	draw(s, [[x + 20, y + 124], [x + 20, y + 52], [x + 12, y + 44]], 1.3);
	draw(s, [[x + 13, y + 124], [x + 27, y + 124]], 1.4);
	loop(s, ellipse(x + 10, y + 42, 3.2, 4, 12), 1.2);
	if (lit) {
		draw(s, [[x - 14, y + 52], [x - 8, y + 70], [x + 18, y + 62]], 1.5);
		draw(s, [[x + 14, y + 52], [x + 20, y + 66], [x + 19, y + 60]], 1.5);
		for (const side of [-1, 1]) for (const k of [0, 4]) draw(s, [[x + side * (11 + k), y + 104 + k], [x + side * (14 + k), y + 108 + k]], 0.7);
		for (const [dx, dy] of [[-17, 18], [16, 16], [-19, 30]] as P[]) {
			const drop: P[] = [[x + dx, y + dy - 4], [x + dx + 2.4, y + dy + 1], [x + dx, y + dy + 3], [x + dx - 2.4, y + dy + 1]];
			dab(s, drop, BLUE);
			marks.push(onAccent(s, () => loop(s, drop, 0.9)));
		}
	} else {
		for (const side of [-1, 1]) draw(s, [[x + side * 14, y + 52], [x + side * 16, y + 70], [x + side * 10, y + 84]], 1.5);
		for (const [nx, ny] of [[x - 22, y + 20], [x - 16, y + 8]] as P[]) {
			loop(s, ellipse(nx, ny, 2.4, 1.8, 10), 1.1);
			draw(s, [[nx + 2.2, ny], [nx + 2.2, ny - 8], [nx + 5, ny - 6]], 1);
		}
	}
}

// All three, 180 x 260: the mime, the juggler and the singer across, in the dark on the top row and in the light below.
function cast(): string {
	const s = sheet(9301);
	const marks: string[] = [];
	const paper: P[][] = [];
	for (const [row, pose] of [[0, 'dark'], [1, 'lit']] as const) {
		const y = row * 130;
		mime(s, 30, y, pose);
		juggler(s, 90, y, pose, marks);
		singer(s, 150, y, pose, marks);
		for (const x of [30, 90, 150]) {
			paper.push(ellipse(x, y + 32, 11, 13, 28));
			paper.push([[x - 13, y + 49], [x + 13, y + 49], [x + 12, y + 88], [x + 10, y + 122], [x - 10, y + 122], [x - 12, y + 88]]);
		}
	}
	return finish(s, '0 0 180 260', paper, marks.join(''));
}

write('st-spot-theatre', theatre());
write('st-spot-lamp', lamp());
write('st-spot-cast', cast());
