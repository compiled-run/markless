// Red light, green light for Links "your function can change the page": the field seen from the start line, the giant doll (back, turning, front), the runner in a green tracksuit, her song bubbles, the out room, the next-round stairs and the sign back to the start.
// Run from website/: node --experimental-strip-types scripts/example-art/links-navigate-redlight.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { DARK, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const ORANGE = '#f4a259';
const HAIR = '#3a322b';
const SUIT = '#7cc0a4';
const DOLL_SKIN = '#f6dcc4';
const SKIN = '#e2ad86';
const SKY = '#a9cdea';
const LEAF = '#a8cf8e';
const WOOD = '#e3b883';
const MINT = '#bfe3c7';

const band = (limb: P[], w: number, colour: string) =>
	`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${limb.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>`;

// The field from behind the start line, 200 x 280: the painted wall's foot at y 98, the finish line at y 106, the start line at y 264, lanes running to a point above the wall.
function field(): string {
	const s = sheet(9101);
	const marks: string[] = [];
	dab(s, box(0, 0, 200, 7), SKY);
	for (const [x, y, w] of [[26, 28, 30], [48, 62, 22], [182, 40, 26], [160, 78, 18]] as const) {
		const cloud: P[] = [...arc(x, y, w * 0.5, 6, 180, 360, 10), ...arc(x + w * 0.45, y + 1, w * 0.3, 5, 270, 450, 8), [x - w * 0.5, y + 6]];
		dab(s, cloud, CREAM);
		marks.push(onAccent(s, () => loop(s, cloud, 0.9)));
	}
	draw(s, [[0, 98], [200, 98.5]], 1.8);
	draw(s, [[0, 101.5], [200, 101.5]], 0.8);
	// The tree behind the doll, leaves in clumps.
	draw(s, [[147, 99], [149, 70], [145, 44], [149, 16]], 3);
	draw(s, [[155, 99], [154, 72], [158, 48]], 2);
	shade(s, [[149, 99], [154, 99], [154, 46], [149, 46]], -0.9, 1.8);
	for (const twig of [[[147, 60], [128, 44], [114, 42]], [[148, 40], [166, 22]], [[148, 26], [136, 10]], [[155, 56], [176, 40], [190, 42]], [[153, 76], [174, 70]], [[149, 18], [158, 4]]] as P[][]) draw(s, twig, 1.3);
	for (const [x, y, r] of [[116, 38, 7], [134, 10, 6], [164, 18, 7], [186, 36, 7], [174, 64, 6], [154, 4, 5]] as const) {
		const clump = ellipse(x, y, r, r * 0.7, 14);
		dab(s, clump, LEAF);
		marks.push(onAccent(s, () => loop(s, clump, 0.9)));
	}
	// Lanes in chalk, running toward a point high above the wall.
	const vp: P = [100, -90];
	for (const foot of [-110, -30, 50, 150, 230, 310]) {
		for (let t = 0.02; t < 0.9; t += 0.035) {
			const at = (k: number): P => [foot + (vp[0] - foot) * k, 280 + (vp[1] - 280) * k];
			const a = at(t);
			const b = at(t + 0.018);
			if (a[1] > 110 && a[1] < 262) draw(s, [a, b], 0.6);
		}
	}
	// Sand ridges and pebbles.
	for (const [x, y] of [[30, 126], [168, 140], [14, 186], [120, 172], [182, 214], [70, 226], [44, 156], [150, 250], [96, 132], [110, 236], [24, 248]] as P[]) draw(s, arc(x, y, 8, 1.8, 200, 340, 6), 0.65);
	for (const [x, y] of [[52, 116], [96, 152], [138, 196], [22, 220], [176, 168], [84, 196], [130, 122], [60, 272], [160, 276]] as P[]) loop(s, ellipse(x, y, 1.6, 1, 8), 0.6);
	// The doll's shadow on the sand.
	shade(s, ellipse(100, 101.5, 24, 3.4, 22), -0.2, 1.3);
	// Finish line, then the start line.
	const finishLine = box(4, 105, 196, 109);
	const startLine = box(0, 262, 200, 267.5);
	dab(s, finishLine, PINK);
	dab(s, startLine, CREAM);
	marks.push(onAccent(s, () => {
		loop(s, finishLine, 1.1);
		loop(s, startLine, 1.1);
	}));
	return finish(s, '0 0 200 280', [], marks.join(''));
}

type Look = 'back' | 'side' | 'front';

// The doll in an 80 x 140 cell, feet on y 136. Her body stays turned to the tree; only her head turns round.
function doll(s: Sheet, ox: number, look: Look): string {
	const at = (x: number, y: number): P => [ox + x, y];
	const move = (points: P[]): P[] => points.map(([x, y]) => at(x, y));
	const head = ellipse(ox + 40, 34, 18, 18, 30);
	const dress = move([[26, 60], [54, 60], [62, 112], [18, 112]]);
	const shirt = move([[24, 54], [56, 54], [60, 68], [54, 70], [26, 70], [20, 68]]);
	const arms = [move([[21, 64], [16, 90], [20, 98], [25, 72]]), move([[59, 64], [64, 90], [60, 98], [55, 72]])];
	const socks = [box(ox + 28, 112, ox + 36, 128), box(ox + 44, 112, ox + 52, 128)];
	const shoes = [roundRect(ox + 25, 127, ox + 37, 135, 3), roundRect(ox + 43, 127, ox + 55, 135, 3)];
	const bob = move(
		look === 'front'
			? [[21, 46], [20, 26], [28, 14], [40, 10], [52, 14], [60, 26], [59, 46], [55, 46], [55, 28], [25, 28], [25, 46]]
			: look === 'side'
				? [[21, 48], [20, 26], [28, 14], [40, 10], [52, 14], [58, 24], [50, 26], [44, 32], [42, 50], [30, 50]]
				: [[21, 48], [20, 26], [28, 14], [40, 10], [52, 14], [60, 26], [59, 48], [40, 50]],
	);
	const tails = look === 'side' ? [ellipse(ox + 17, 38, 5, 4, 12)] : [ellipse(ox + 17, 38, 5, 4, 12), ellipse(ox + 63, 38, 5, 4, 12)];
	const bow: P[] = move([[34, 62], [29, 58], [29, 67], [34, 63.5], [46, 63.5], [51, 67], [51, 58], [46, 62]]);
	dab(s, shirt, YELLOW);
	for (const arm of arms) dab(s, arm, DOLL_SKIN);
	dab(s, dress, ORANGE);
	dab(s, bow, ORANGE);
	for (const sock of socks) dab(s, sock, CREAM);
	for (const shoe of shoes) dab(s, shoe, HAIR);
	dab(s, head, DOLL_SKIN);
	dab(s, bob, HAIR);
	for (const tail of tails) dab(s, tail, HAIR);
	const marks = onAccent(s, () => {
		loop(s, shirt, 1.3);
		for (const arm of arms) loop(s, arm, 1.2);
		loop(s, dress, 1.5);
		// The straps cross at her back, under a bow.
		draw(s, move([[29, 60], [51, 54]]), 1.1);
		draw(s, move([[51, 60], [29, 54]]), 1.1);
		loop(s, bow, 1);
		dot(s, ox + 40, 63, 1.6);
		for (const x of [26, 40, 54]) draw(s, [at(x, 92), at(x + (x - 40) * 0.2, 112)], 0.6);
		for (const sock of socks) loop(s, sock, 1);
		loop(s, head, 1.4);
		if (look === 'front') {
			for (const x of [33, 47]) {
				loop(s, ellipse(ox + x, 37, 4.4, 5, 14), 1);
				dot(s, ox + x, 38, 2.2);
			}
			dab(s, ellipse(ox + 29, 45, 3.2, 2, 10), PINK);
			dab(s, ellipse(ox + 51, 45, 3.2, 2, 10), PINK);
			draw(s, arc(ox + 40, 45, 3, 2, 20, 160, 6), 1);
		}
		if (look === 'side') {
			loop(s, ellipse(ox + 51, 37, 2.6, 3.6, 12), 0.9);
			dot(s, ox + 52, 37.6, 1.5);
			draw(s, [at(57, 38), at(59.5, 42), at(56.5, 43)], 1);
			draw(s, arc(ox + 54, 47, 2.4, 1.4, 40, 160, 5), 0.9);
			dab(s, ellipse(ox + 49, 45, 2.6, 1.8, 10), PINK);
		}
	});
	loop(s, bob, 1);
	for (const tail of tails) loop(s, tail, 0.8);
	for (const shoe of shoes) loop(s, shoe, 0.9);
	loop(s, dress, 0.8);
	const tailBands = tails.map((tail) => `<path fill="${YELLOW}" d="M${(tail[0]![0] - 3.2).toFixed(1)},${(tail[0]![1] - 2.6).toFixed(1)}h2.4v5.2h-2.4z"/>`).join('');
	const shine =
		look === 'back'
			? band([at(40, 14), at(40, 46)], 0.7, CREAM)
			: look === 'front'
				? band([at(27, 27), at(53, 27)], 0.7, CREAM) + band([at(31.6, 35.4), at(32.6, 35.4)], 1, CREAM) + band([at(45.6, 35.4), at(46.6, 35.4)], 1, CREAM)
				: band([at(28, 18), at(46, 16)], 0.7, CREAM) + band([at(50.8, 36.2), at(51.5, 36.2)], 0.8, CREAM);
	return marks + shine + tailBands;
}

function dolls(): string {
	const s = sheet(9201);
	const marks = (['back', 'side', 'front'] as const).map((look, i) => doll(s, i * 80, look)).join('');
	return finish(s, '0 0 240 140', [], marks);
}

type Pose = 'ready' | 'stride' | 'frozen' | 'slumped' | 'cheer';

// The runner in a 40 x 60 cell, feet on y 57: from behind on the field, from the front in the rooms.
function runner(s: Sheet, ox: number, pose: Pose, flip = false): string {
	const fx = (x: number) => (flip ? 40 - x : x);
	const at = (x: number, y: number): P => [ox + fx(x), y];
	const line = (points: [number, number][]): P[] => points.map(([x, y]) => at(x, y));
	const front = pose === 'slumped' || pose === 'cheer';
	const sit = pose === 'slumped';
	const bob = pose === 'stride' ? -1 : 0;
	const hy = (sit ? 22 : 11) + bob;
	const neck = hy + 7;
	const hip = sit ? 41 : 36 + bob;
	const torso = line([[13.5, neck + 1], [26.5, neck + 1], [25.5, hip], [14.5, hip]]);
	const legs: P[][] = {
		ready: [line([[17, hip], [16.5, 46], [16, 55.5]]), line([[23, hip], [23.5, 46], [24, 55.5]])],
		stride: [line([[17, hip], [16, 46], [15.5, 55.5]]), line([[23, hip], [25.5, 43], [26, 48.5]])],
		frozen: [line([[17, hip], [16.5, 46], [16.5, 55.5]]), line([[23, hip], [29, 42], [31, 49]])],
		slumped: [line([[16, hip], [15, 45], [14.5, 55.5]]), line([[24, hip], [25, 45], [25.5, 55.5]])],
		cheer: [line([[17, hip], [15, 46], [13.5, 55.5]]), line([[23, hip], [25, 46], [26.5, 55.5]])],
	}[pose];
	const arms: P[][] = {
		ready: [line([[14, neck + 2], [12, 28], [12.5, 34]]), line([[26, neck + 2], [28, 28], [27.5, 34]])],
		stride: [line([[14, neck + 2], [10.5, 26], [11.5, 32]]), line([[26, neck + 2], [30, 24], [28, 28]])],
		frozen: [line([[14, neck + 2], [7, 22], [2.5, 18.5]]), line([[26, neck + 2], [33, 16], [37.5, 11]])],
		slumped: [line([[14, neck + 2], [13, 35], [18.5, 44]]), line([[26, neck + 2], [27, 35], [21.5, 44]])],
		cheer: [line([[14, neck + 2], [9, 12], [7, 3]]), line([[26, neck + 2], [31, 12], [33, 3]])],
	}[pose];
	const head = ellipse(ox + 20, hy, 5.6, 6.3, 20);
	const limbs = [...legs, ...arms].map((limb, i) => band(limb, i < 2 ? 5.4 : 4.4, DARK) + band(limb, i < 2 ? 3.4 : 2.5, SUIT)).join('');
	dab(s, torso, SUIT);
	if (front) dab(s, head, SKIN);
	if (!front) dab(s, ellipse(ox + 20, hy - 0.4, 5.4, 6, 18), HAIR);
	else dab(s, arc(ox + 20, hy - 0.6, 6, 6.2, 180, 360, 12), HAIR);
	const marks = onAccent(s, () => {
		loop(s, torso, 1.1);
		draw(s, line([[20, neck + 1], [20, hip - 1]]), 0.5);
		const patch = front ? line([[21.5, neck + 4], [25, neck + 4], [25, neck + 8], [21.5, neck + 8]]) : line([[16.5, neck + 4], [23.5, neck + 4], [23.5, neck + 10], [16.5, neck + 10]]);
		dab(s, patch, CREAM);
		loop(s, patch, 0.6);
		const tick = (x: number) => draw(s, line([[x, front ? neck + 5 : neck + 5.5], [x, front ? neck + 7 : neck + 8.5]]), 0.45);
		if (front) [22.6, 23.9].forEach(tick);
		else [18.3, 20, 21.7].forEach(tick);
		for (const leg of legs) {
			const end = leg.at(-1);
			if (!end) continue;
			const shoe = ellipse(end[0], end[1] + 1, 2.8, 1.8, 10);
			dab(s, shoe, CREAM);
			loop(s, shoe, 0.8);
		}
		loop(s, head, 1.1);
		if (!front) {
			dab(s, ellipse(ox + 14.4, hy + 1, 1.2, 1.8, 8), SKIN);
			dab(s, ellipse(ox + 25.6, hy + 1, 1.2, 1.8, 8), SKIN);
			draw(s, [[ox + 15.5, hy - 4], [ox + 18, hy - 5.6], [ox + 21, hy - 5.4]], 0.5);
		} else if (sit) {
			draw(s, [[ox + 16.6, hy + 0.8], [ox + 18.6, hy + 1.6]], 0.8);
			draw(s, [[ox + 23.4, hy + 0.8], [ox + 21.4, hy + 1.6]], 0.8);
			draw(s, arc(ox + 20, hy + 5.6, 2.4, 1.4, 200, 340, 6), 0.8);
		} else {
			dot(s, ox + 17.6, hy, 0.9);
			dot(s, ox + 22.4, hy, 0.9);
			draw(s, arc(ox + 20, hy + 2.2, 2.8, 2.2, 10, 170, 8), 0.9);
		}
	});
	// His dark hair keeps an edge in the page's ink on a dark page.
	loop(s, ellipse(ox + 20, hy - 0.3, 6.4, 7, 20), 0.7);
	let extra = '';
	if (pose === 'frozen' || pose === 'slumped') {
		for (const [x, y] of pose === 'frozen' ? [[29, 4], [31.5, 8]] : [[28, 12]]) {
			const drop: P[] = [at(x, y - 2.2), at(x + 1.3, y + 0.4), at(x, y + 1.4), at(x - 1.3, y + 0.4)];
			dab(s, drop, SKY);
			extra += onAccent(s, () => loop(s, drop, 0.6));
		}
	}
	return limbs + marks + extra;
}

// Six cells: ready, stride, the other stride, frozen, slumped on the bench, cheering.
function runners(): string {
	const s = sheet(9301);
	const cells: [Pose, boolean][] = [['ready', false], ['stride', false], ['stride', true], ['frozen', false], ['slumped', false], ['cheer', false]];
	const marks = cells.map(([pose, flip], i) => runner(s, i * 40, pose, flip)).join('');
	return finish(s, '0 0 240 60', [], marks);
}

// Her words, 72 x 34 per frame: a round bubble for the song, a spiky one for the shout; the tail points right, to her.
function bubbles(): string {
	const s = sheet(9401);
	const marks: string[] = [];
	for (const shout of [false, true]) {
		const ox = shout ? 72 : 0;
		const body: P[] = shout
			? Array.from({ length: 26 }, (_, i): P => {
					const a = (i / 26) * Math.PI * 2;
					const r = i % 2 ? 1 : 1.14;
					return [ox + 33 + Math.cos(a) * 30 * r, 16 + Math.sin(a) * 12.5 * r];
				})
			: roundRect(ox + 2, 3, ox + 64, 29, 10);
		const tail: P[] = [[ox + 58, 21], [ox + 71, 26], [ox + 60, 14]];
		dab(s, body, CREAM);
		dab(s, tail, CREAM);
		marks.push(onAccent(s, () => {
			loop(s, body, 1.2);
			draw(s, tail, 1.1);
		}));
	}
	return finish(s, '0 0 144 34', [], marks.join(''));
}

// The room you are sent to, 200 x 280: a bench along the wall, a board for its sign, a window with the doll still looking in.
function outRoom(): string {
	const s = sheet(9501);
	const marks: string[] = [];
	draw(s, [[0, 190], [200, 190.5]], 1.8);
	for (const y of [206, 228, 254]) draw(s, [[0, y], [200, y]], 0.5);
	for (const x of [20, 70, 130, 180]) draw(s, [[x, 190], [x - 12, 280]], 0.45);
	// The board the sign hangs on.
	const board = roundRect(46, 42, 154, 92, 4);
	dab(s, board, CREAM);
	draw(s, [[64, 14], [62, 42]], 1);
	draw(s, [[136, 14], [138, 42]], 1);
	// The window, and her face filling it.
	const glass = ellipse(166, 132, 22, 22, 32);
	dab(s, glass, SKY);
	const face = ellipse(168, 142, 19, 19, 28);
	dab(s, face, DOLL_SKIN);
	const fringe: P[] = [[148, 140], [150, 126], [162, 118], [180, 120], [188, 130], [188, 138], [182, 130], [154, 132]];
	dab(s, fringe, HAIR);
	marks.push(onAccent(s, () => {
		loop(s, board, 1.5);
		dot(s, 53, 49, 1.4);
		dot(s, 147, 49, 1.4);
		for (const x of [160, 176]) {
			loop(s, ellipse(x, 141, 4.4, 5.2, 14), 1);
			dot(s, x, 142, 2.2);
		}
		dab(s, ellipse(154, 150, 3, 1.8, 8), PINK);
	}));
	loop(s, fringe, 0.8);
	loop(s, glass, 2.2);
	loop(s, ellipse(166, 132, 26, 26, 36), 1.3);
	draw(s, [[140, 132], [192, 132]], 1.1);
	// The bench: one long seat on four legs, its feet on y 222.
	const seat = roundRect(16, 194, 184, 202, 2.5);
	const legs = [[26, 202], [48, 202], [148, 202], [170, 202]].map(([x, y]): P[] => box(x!, y!, x! + 5, 222));
	dab(s, seat, WOOD);
	for (const leg of legs) dab(s, leg, WOOD);
	marks.push(onAccent(s, () => {
		loop(s, seat, 1.4);
		draw(s, [[20, 198], [180, 198]], 0.5);
		for (const leg of legs) loop(s, leg, 1);
	}));
	shade(s, [[16, 222], [184, 222], [190, 227], [10, 227]], -0.3, 1.5);
	return finish(s, '0 0 200 280', [], marks.join(''));
}

// The next round, 200 x 280: pastel stairs up to an open door, a board above it, streamers.
function nextRoom(): string {
	const s = sheet(9601);
	const marks: string[] = [];
	draw(s, [[0, 200], [200, 200.5]], 1.4);
	const colours = [PINK, SKY, YELLOW, MINT, PINK, SKY, YELLOW, MINT];
	// Eight steps, each 18 high, from the floor at y 274 to the landing at y 130.
	for (let i = 0; i < 8; i++) {
		const y = 274 - i * 18;
		const inset = i * 6;
		const riser = box(26 + inset, y - 18, 174 - inset, y);
		dab(s, riser, colours[i] ?? PINK);
		marks.push(onAccent(s, () => {
			loop(s, riser, 1.2);
			shade(s, box(162 - inset, y - 17, 173 - inset, y - 1), -0.9, 1.9);
		}));
	}
	const landing = box(72, 116, 128, 130);
	dab(s, landing, CREAM);
	// The door, open, light inside.
	const frame = box(80, 50, 120, 116);
	const light: P[] = [[85, 55], [115, 55], [115, 116], [85, 116]];
	const door: P[] = [[115, 55], [130, 48], [130, 122], [115, 116]];
	dab(s, light, YELLOW);
	dab(s, door, WOOD);
	marks.push(onAccent(s, () => {
		loop(s, landing, 1.1);
		loop(s, light, 1.1);
		loop(s, door, 1.3);
		dot(s, 127, 86, 1.4);
		for (const y of [64, 76, 88, 100]) draw(s, [[90, y], [110, y - 3]], 0.45);
	}));
	loop(s, frame, 2);
	// The board over the door.
	const board = roundRect(58, 20, 142, 44, 3.5);
	dab(s, board, CREAM);
	draw(s, [[72, 0], [72, 20]], 1);
	draw(s, [[128, 0], [128, 20]], 1);
	marks.push(onAccent(s, () => loop(s, board, 1.3)));
	// Streamers and confetti.
	for (const [x0, colour] of [[168, PINK], [190, MINT]] as const) {
		const wave: P[] = Array.from({ length: 16 }, (_, i): P => [x0 + Math.sin(i * 0.9) * 4, 2 + i * 8]);
		marks.push(band(wave, 2.8, colour));
		draw(s, wave, 0.5);
	}
	const bits: [number, number, string][] = [[24, 70, YELLOW], [46, 52, SKY], [150, 60, PINK], [156, 100, YELLOW], [20, 130, MINT], [182, 150, SKY], [56, 96, PINK], [148, 18, MINT], [12, 176, YELLOW], [186, 186, PINK], [36, 160, SKY], [164, 136, MINT]];
	for (const [x, y, colour] of bits) {
		const bit = box(x, y, x + 3.4, y + 2.2);
		dab(s, bit, colour);
		marks.push(onAccent(s, () => loop(s, bit, 0.5)));
	}
	return finish(s, '0 0 200 280', [], marks.join(''));
}

// The way back, an arrow-shaped plank pointing left, 100 x 22.
function signBack(): string {
	const s = sheet(9701);
	const plank: P[] = [[2, 11], [14, 2], [97, 2.5], [98, 20], [14, 20.5]];
	dab(s, plank, WOOD);
	const marks = onAccent(s, () => {
		loop(s, plank, 1.3);
		dot(s, 92, 11, 1.1);
	});
	return finish(s, '0 0 100 22', [], marks);
}

write('links-rlgl-field', field());
write('links-rlgl-doll', dolls());
write('links-rlgl-runner', runners());
write('links-rlgl-bubble', bubbles());
write('links-rlgl-out', outRoom());
write('links-rlgl-next', nextRoom());
write('links-rlgl-sign', signBack());
