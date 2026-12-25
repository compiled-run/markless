// The skydiver for Links "your function can change the page" (take 5): the jump plane, the diver's five poses, her canopy open and collapsed, the wrist altimeter and its needle, the ripcord handle, the ground far below, clouds, the field and the haystack she lands in, and the tag back up to the plane.
// Run from website/: node --experimental-strip-types scripts/example-art/links-navigate-r6-skydive.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { DARK, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const SUIT = '#f4a259';
const SKIN = '#e2ad86';
const HAIR = '#3a322b';
const SKY = '#a9cdea';
const LEAF = '#a8cf8e';
const MINT = '#bfe3c7';
const STRAW = '#ecc865';


const band = (limb: P[], w: number, colour: string) =>
	`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${limb.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>`;

// Hand-lettered numerals for the dial, in a box `size` tall centred on (x, y).
function numeral(s: Sheet, n: number, x: number, y: number, size: number) {
	const w = size * 0.55;
	const h = size;
	const at = (u: number, v: number): P => [x - w / 2 + u * w, y - h / 2 + v * h];
	const strokes: Record<number, P[][]> = {
		0: [arc(x, y, w / 2, h / 2, 0, 360, 18)],
		3: [[at(0.05, 0.12), at(0.5, 0), at(0.95, 0.2), at(0.45, 0.48), at(1, 0.72), at(0.5, 1), at(0, 0.86)]],
		6: [[at(0.9, 0.05), at(0.3, 0.3), at(0.05, 0.7), at(0.3, 1), at(0.85, 0.92), at(0.9, 0.6), at(0.4, 0.5), at(0.1, 0.7)]],
		9: [[at(0.95, 0.4), at(0.6, 0.52), at(0.1, 0.4), at(0.15, 0.05), at(0.7, 0), at(0.95, 0.3), at(0.8, 0.75), at(0.2, 1)]],
	};
	for (const line of strokes[n] ?? []) draw(s, line, size * 0.09);
}

type Pose = 'fall' | 'hang' | 'cheer' | 'legs';

// One diver in an 80 x 80 cell, big head, small body. Her head, torso and harness sit in the same place in every pose but the last, so the ripcord handle stays put.
function diver(s: Sheet, ox: number, pose: Pose): string {
	if (pose === 'legs') return legsUp(s, ox);
	const down = pose === 'cheer' ? 3 : 0;
	const at = (x: number, y: number): P => [ox + x, y + down];
	const line = (points: [number, number][]): P[] => points.map(([x, y]) => at(x, y));
	const torso = line([[31, 28], [49, 28], [47.5, 46], [32.5, 46]]);
	const arms: P[][] = {
		fall: [line([[32, 30], [19, 32], [12, 20]]), line([[48, 30], [61, 32], [68, 20]])],
		hang: [line([[32, 30], [25, 18], [26, 4]]), line([[48, 30], [55, 18], [54, 4]])],
		cheer: [line([[32, 30], [22, 18], [17, 7]]), line([[48, 30], [58, 18], [63, 7]])],
	}[pose];
	const legs: P[][] = {
		fall: [line([[36, 46], [26, 56], [26, 69]]), line([[44, 46], [54, 56], [54, 69]])],
		hang: [line([[36.5, 46], [36, 58], [35.5, 71]]), line([[43.5, 46], [44, 58], [44.5, 71]])],
		cheer: [line([[36, 46], [34.5, 60], [33.5, 72]]), line([[44, 46], [45.5, 60], [46.5, 72]])],
	}[pose];
	const limbs = [...legs, ...arms].map((limb, i) => band(limb, i < 2 ? 7.4 : 6.2, DARK) + band(limb, i < 2 ? 5.2 : 4.1, SUIT)).join('');
	const head = ellipse(ox + 40, 15 + down, 10.5, 11, 28);
	const helmet = [...arc(ox + 40, 15 + down, 11.6, 12, 185, 355, 16), at(51, 12.5), at(29, 12.5)];
	const lens = [ellipse(ox + 35.4, 16.5 + down, 4.3, 3.6, 14), ellipse(ox + 44.6, 16.5 + down, 4.3, 3.6, 14)];
	const ends = (limbs: P[][]) => limbs.map((limb) => limb.at(-1)).filter((end): end is P => end !== undefined);
	const gloves = ends(arms).map(([x, y]) => ellipse(x, y, 3, 3, 12));
	const boots = ends(legs).map(([x, y]) => ellipse(x, y + 1.6, 4, 2.7, 12));
	dab(s, torso, SUIT);
	dab(s, head, SKIN);
	dab(s, helmet, CREAM);
	for (const glass of lens) dab(s, glass, SKY);
	for (const piece of [...gloves, ...boots]) dab(s, piece, HAIR);
	const marks = onAccent(s, () => {
		loop(s, torso, 1.2);
		// The harness: two straps, a chest strap and the leg loops.
		draw(s, line([[35.5, 29], [35.5, 46]]), 1.3);
		draw(s, line([[44.5, 29], [44.5, 46]]), 1.3);
		draw(s, line([[33, 36], [47, 36]]), 1.1);
		draw(s, line([[32.5, 45], [36.5, 48], [40, 45], [43.5, 48], [47.5, 45]]), 1);
		// The cable housing from the handle up over her shoulder.
		draw(s, line([[45.5, 37], [47, 31], [46, 27]]), 0.7);
		for (const piece of [...gloves, ...boots]) loop(s, piece, 0.8);
		loop(s, head, 1.3);
		loop(s, helmet, 1.2);
		draw(s, line([[29, 16.5], [31, 16.5]]), 1.2);
		draw(s, line([[49, 16.5], [51, 16.5]]), 1.2);
		for (const glass of lens) loop(s, glass, 1);
		dot(s, ox + 35.6, 16.8 + down, 1.3);
		dot(s, ox + 44.4, 16.8 + down, 1.3);
		if (pose === 'hang') draw(s, arc(ox + 40, 21 + down, 3.4, 2.4, 15, 165, 7), 1);
		else {
			const grin = [...arc(ox + 40, 20.8 + down, 3.4, 3, 0, 180, 9)];
			dab(s, grin, RED);
			loop(s, grin, 0.9);
		}
		dab(s, ellipse(ox + 31.6, 21 + down, 2, 1.3, 8), PINK);
		dab(s, ellipse(ox + 48.4, 21 + down, 2, 1.3, 8), PINK);
	});
	// Wind past her hands and feet in free fall.
	if (pose === 'fall') for (const [x, y, len] of [[8, 14, 8], [72, 14, 8], [20, 76, 6], [60, 76, 6], [4, 30, 5], [76, 30, 5]] as const) draw(s, [at(x, y), at(x + 0.6, y - len)], 0.6);
	return limbs + marks;
}

// Her legs sticking up out of the hay, boots in the air; the hay round her knees in front.
function legsUp(s: Sheet, ox: number): string {
	const at = (x: number, y: number): P => [ox + x, y];
	const line = (points: [number, number][]): P[] => points.map(([x, y]) => at(x, y));
	const legs = [line([[37, 72], [33, 52], [27, 34]]), line([[43, 72], [48, 54], [55, 36]])];
	const limbs = legs.map((leg) => band(leg, 7.2, DARK) + band(leg, 5, SUIT)).join('');
	const boots = [roundRect(ox + 21, 26, ox + 32, 34, 2.5), roundRect(ox + 51, 28, ox + 62, 36, 2.5)];
	for (const boot of boots) dab(s, boot, HAIR);
	const tuft: P[] = [[16, 80], [18, 70], [23, 74], [26, 64], [31, 71], [36, 62], [40, 70], [45, 61], [49, 70], [54, 63], [57, 72], [62, 66], [64, 80]].map(([x, y]) => at(x!, y!));
	dab(s, tuft, STRAW);
	const marks = onAccent(s, () => {
		for (const boot of boots) loop(s, boot, 1);
		draw(s, line([[22, 33], [31, 33]]), 0.7);
		draw(s, line([[52, 35], [61, 35]]), 0.7);
		loop(s, tuft, 1.1);
		for (const [x, y] of [[22, 76], [30, 72], [38, 75], [46, 72], [54, 76], [26, 79], [50, 79]] as const) draw(s, [at(x, y), at(x + 3, y - 5)], 0.6);
	});
	return limbs + marks;
}

function divers(): string {
	const s = sheet(7101);
	const poses: Pose[] = ['fall', 'hang', 'cheer', 'legs'];
	const marks = poses.map((pose, i) => diver(s, i * 80, pose)).join('');
	return finish(s, '0 0 320 80', [], marks);
}

// The canopy, 120 x 64 a frame: open, with its lines meeting at her shoulders at the foot of the frame; then collapsed on the ground.
function canopies(): string {
	const s = sheet(7201);
	const marks: string[] = [];
	const colours = [YELLOW, SKY, YELLOW, MINT, YELLOW, SKY, YELLOW];
	const top = (x: number) => 4 + Math.pow((x - 60) / 54, 2) * 9;
	const foot = (x: number) => 20 + Math.pow((x - 60) / 54, 2) * 6;
	for (let i = 0; i < 7; i++) {
		const x0 = 6 + i * (108 / 7);
		const x1 = x0 + 108 / 7;
		const cell: P[] = [[x0, top(x0)], [x1, top(x1)], [x1, foot(x1)], [(x0 + x1) / 2, foot((x0 + x1) / 2) + 1.6], [x0, foot(x0)]];
		dab(s, cell, colours[i] ?? YELLOW);
		marks.push(onAccent(s, () => loop(s, cell, 1)));
	}
	shade(s, [[8, 16], [112, 16], [112, 25], [8, 25]], -0.3, 2.2);
	for (let i = 0; i <= 7; i++) {
		const x = 6 + i * (108 / 7);
		draw(s, [[x, foot(x)], [i < 4 ? 52 : 68, 63]], 0.45);
	}
	// Collapsed: a heap of the same cloth, its lines trailing off to the left.
	const heap: P[] = [[140, 62], [146, 50], [156, 46], [166, 52], [176, 42], [190, 44], [200, 50], [212, 46], [226, 54], [232, 63]];
	dab(s, heap, YELLOW);
	const fold: P[] = [[160, 62], [166, 54], [176, 50], [186, 56], [196, 52], [206, 63]];
	dab(s, fold, SKY);
	marks.push(onAccent(s, () => {
		loop(s, heap, 1.2);
		loop(s, fold, 0.9);
		for (const x of [170, 188, 204, 218]) draw(s, [[x, 48 + (x % 5)], [x - 3, 61]], 0.5);
	}));
	for (const dy of [0, 2.5, 5]) draw(s, [[142, 61 - dy], [130, 60 - dy * 0.6], [122, 62 - dy * 0.3]], 0.4);
	return finish(s, '0 0 240 64', [], marks.join(''));
}

// The jump plane, 180 x 76, nose to the left: a high wing on a strut, the door open behind it, the main wheel and its step clear of where she hangs, at about (101, 40).
function plane(): string {
	const s = sheet(7301);
	const body: P[] = [[10, 40], [16, 30], [40, 26], [110, 28], [158, 31], [170, 22], [176, 22], [178, 40], [150, 46], [62, 54], [24, 52]];
	const wing: P[] = roundRect(46, 21, 120, 28, 3);
	const fin: P[] = [[154, 31], [164, 6], [177, 6], [178, 30]];
	const tail: P[] = [[150, 37], [180, 33], [180, 39], [152, 41]];
	const door: P[] = roundRect(80, 31, 104, 51, 2);
	const windows = [roundRect(42, 31, 56, 38, 2), roundRect(60, 31, 74, 38, 2)];
	const stripe: P[] = [[14, 44], [150, 39], [150, 41.5], [16, 47]];
	for (const part of [body, fin, tail, wing]) dab(s, part, CREAM);
	dab(s, stripe, SKY);
	for (const pane of windows) dab(s, pane, SKY);
	const marks = onAccent(s, () => {
		for (const part of [body, fin, tail]) loop(s, part, 1.4);
		loop(s, stripe, 0.6);
		for (const pane of windows) loop(s, pane, 0.9);
		// The door stands open, dark inside.
		shade(s, door, -0.9, 1.1);
		loop(s, door, 1.3);
		dot(s, 22, 37, 1.1);
	});
	let ink = '';
	// The propeller, a blur at the nose.
	draw(s, [[12, 40], [7, 40]], 1.4);
	loop(s, ellipse(7, 40, 2.4, 13, 16), 0.6);
	// Wheels on their legs, the step over the main wheel.
	for (const [x, y] of [[26, 66], [66, 68]] as const) {
		draw(s, [[x + 3, 52], [x, y - 3]], 1.2);
		const wheel = ellipse(x, y, 4.5, 4.5, 14);
		dab(s, wheel, HAIR);
		ink += onAccent(s, () => loop(s, wheel, 1));
	}
	draw(s, [[60, 57], [74, 57]], 1.6);
	draw(s, [[150, 45], [158, 54]], 0.9);
	loop(s, ellipse(158.5, 55.5, 1.8, 1.8, 10), 0.8);
	// The wing over everything, and its strut down to the fuselage.
	ink += onAccent(s, () => loop(s, wing, 1.4));
	draw(s, [[114, 28], [88, 55]], 1.8);
	draw(s, [[116, 28], [90, 55]], 0.6);
	return finish(s, '0 0 182 76', [], marks + ink);
}

// The wrist altimeter, 64 x 64: a dial reading 0 to 12 hundred metres, red below 300, on its strap.
function dial(): string {
	const s = sheet(7401);
	const strap = [box(19, 0, 45, 5), box(19, 59, 45, 64)];
	for (const piece of strap) dab(s, piece, HAIR);
	const face = ellipse(32, 32, 27, 27, 48);
	dab(s, face, CREAM);
	const red: P[] = [...arc(32, 32, 26, 26, -90, 0, 12), ...arc(32, 32, 19, 19, 0, -90, 12)];
	dab(s, red, RED);
	const marks = onAccent(s, () => {
		for (const piece of strap) {
			loop(s, piece, 1);
			draw(s, [[piece[0]![0] + 3, piece[0]![1] + 4], [piece[1]![0] - 3, piece[1]![1] + 4]], 0.4);
		}
		loop(s, face, 1.6);
		loop(s, ellipse(32, 32, 29.5, 29.5, 48), 1.1);
		for (let i = 0; i < 12; i++) {
			const a = ((i * 30 - 90) * Math.PI) / 180;
			const inner = i % 3 === 0 ? 21 : 23;
			draw(s, [[32 + Math.cos(a) * inner, 32 + Math.sin(a) * inner], [32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26]], i % 3 === 0 ? 1.1 : 0.7);
		}
		numeral(s, 0, 32, 14, 7.5);
		numeral(s, 3, 50, 32, 7.5);
		numeral(s, 6, 32, 50, 7.5);
		numeral(s, 9, 14, 32, 7.5);
	});
	return finish(s, '0 0 64 64', [], marks);
}

// The needle, 64 x 64, pointing at 0 from the dial's centre.
function needle(): string {
	const s = sheet(7501);
	const blade: P[] = [[32, 9], [33.6, 32], [32, 38], [30.4, 32]];
	dab(s, blade, DARK);
	loop(s, blade, 0.8);
	const hub = ellipse(32, 32, 2.6, 2.6, 12);
	dab(s, hub, YELLOW);
	const marks = onAccent(s, () => loop(s, hub, 0.8));
	return finish(s, '0 0 64 64', [], marks);
}

// The ripcord handle, 16 x 16: a pink pillow grip on its cable.
function ring(): string {
	const s = sheet(7601);
	const grip: P[] = roundRect(2.5, 5, 13.5, 12.5, 3);
	dab(s, grip, PINK);
	const marks = onAccent(s, () => {
		loop(s, grip, 1.3);
		draw(s, [[5, 9], [11, 9]], 0.6);
		draw(s, [[8, 5], [8, 0.5]], 1.1);
	});
	return finish(s, '0 0 16 16', [], marks);
}

// The ground far below, 400 x 180: a patchwork of fields to the horizon, the haystack in the middle field.
function ground(): string {
	const s = sheet(7701);
	const marks: string[] = [];
	const fields: [P[], string][] = [
		[[[0, 30], [140, 26], [150, 70], [0, 82]], LEAF],
		[[[140, 26], [260, 24], [268, 64], [150, 70]], MINT],
		[[[260, 24], [400, 28], [400, 80], [268, 64]], STRAW],
		[[[0, 82], [150, 70], [130, 180], [0, 180]], MINT],
		[[[150, 70], [268, 64], [282, 180], [130, 180]], LEAF],
		[[[268, 64], [400, 80], [400, 180], [282, 180]], MINT],
	];
	for (const [poly, colour] of fields) {
		dab(s, poly, colour);
		marks.push(onAccent(s, () => loop(s, poly, 1)));
	}
	// Mown rows in the near fields.
	for (let x = 160; x < 270; x += 9) draw(s, [[x, 74], [x - 10 + (x - 200) * 0.1, 176]], 0.4);
	for (let y = 90; y < 176; y += 10) draw(s, [[6, y], [120, y - 12]], 0.35);
	// Hedges and trees along the horizon.
	for (const [x, y, r] of [[30, 26, 7], [56, 25, 5], [176, 21, 6], [300, 23, 8], [330, 24, 5], [372, 25, 6]] as const) {
		const tree = ellipse(x, y, r, r * 0.8, 14);
		dab(s, tree, LEAF);
		marks.push(onAccent(s, () => loop(s, tree, 0.8)));
	}
	// The haystack, right below her.
	const stack: P[] = [[190, 124], [192, 112], [200, 106], [208, 112], [210, 124]];
	dab(s, stack, STRAW);
	marks.push(onAccent(s, () => {
		loop(s, stack, 1.2);
		draw(s, [[195, 116], [196, 122]], 0.5);
		draw(s, [[203, 114], [204, 122]], 0.5);
	}));
	shade(s, [[208, 124], [222, 125], [212, 121]], -0.2, 1.2);
	// A road across the patchwork.
	draw(s, [[60, 180], [110, 120], [146, 72], [168, 30]], 0.9);
	draw(s, [[74, 180], [120, 121], [150, 72], [170, 30]], 0.9);
	// Paper under the fields, so nothing behind them shows through.
	return finish(s, '0 0 400 180', [[[0, 30], [140, 26], [260, 24], [400, 28], [400, 180], [0, 180]]], marks.join(''));
}

// Clouds she falls past, 200 x 300.
function clouds(): string {
	const s = sheet(7801);
	const marks: string[] = [];
	for (const [x, y, w] of [[34, 20, 44], [160, 90, 52], [44, 180, 40], [150, 262, 48]] as const) {
		const cloud: P[] = [...arc(x, y, w * 0.5, 9, 180, 360, 12), ...arc(x + w * 0.42, y + 2, w * 0.3, 7, 270, 450, 8), [x - w * 0.5, y + 8], ...arc(x - w * 0.38, y + 3, w * 0.22, 5, 90, 270, 6)];
		dab(s, cloud, CREAM);
		marks.push(onAccent(s, () => loop(s, cloud, 1)));
	}
	return finish(s, '0 0 200 300', [], marks.join(''));
}

const inside = ([x, y]: P, poly: P[]) => {
	let hit = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [xi, yi] = poly[i]!;
		const [xj, yj] = poly[j]!;
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
	}
	return hit;
};

// A straight line cut into the runs that stay outside `hole`.
function around(s: Sheet, from: P, to: P, hole: P[] | null, w: number) {
	const steps = 40;
	let run: P[] = [];
	for (let i = 0; i <= steps; i++) {
		const point: P = [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps];
		if (hole && inside(point, hole)) {
			if (run.length > 1) draw(s, run, w);
			run = [];
		} else run.push(point);
	}
	if (run.length > 1) draw(s, run, w);
}

// Where she lands, 200 x 260: the same field from the ground, the horizon at y 112.
function landing(withStack: boolean): string {
	const s = sheet(withStack ? 7911 : 7901);
	const marks: string[] = [];
	// The haystack, big, right where she came down: a dome of straw on a wide foot.
	const tufts = seeded(7921);
	const stack: P[] | null = withStack
		? arc(100, 238, 68, 112, 180, 360, 38).map(([x, y], i): P => {
				const out = i % 2 ? 0 : 1 + tufts() * 2.4;
				const a = Math.atan2((y - 238) / 112, (x - 100) / 68);
				return [x + Math.cos(a) * out, y + Math.sin(a) * out];
			})
		: null;
	const cloud: P[] = [...arc(150, 34, 20, 8, 180, 360, 12), ...arc(166, 36, 10, 6, 270, 450, 8), [130, 42]];
	dab(s, cloud, CREAM);
	marks.push(onAccent(s, () => loop(s, cloud, 0.9)));
	const grass: P[] = [[0, 112], [200, 110], [200, 260], [0, 260]];
	dab(s, grass, LEAF);
	marks.push(onAccent(s, () => {
		for (let x = -40; x < 240; x += 22) around(s, [100 + (x - 100) * 0.12, 114], [x, 258], stack, 0.35);
		for (const [x, y] of [[18, 196], [60, 246], [150, 212], [176, 246], [96, 252], [40, 160], [130, 170], [186, 150]] as const) {
			if (stack && inside([x, y], stack)) continue;
			draw(s, [[x - 2, y], [x - 1, y - 4], [x, y], [x + 1, y - 5], [x + 2, y]], 0.6);
		}
	}));
	draw(s, [[0, 112], [200, 110]], 1.5);
	// Trees on the horizon, and a fence across the field.
	for (const [x, r] of [[24, 9], [44, 6], [120, 7], [184, 10]] as const) {
		if (stack && x > 60 && x < 140) continue;
		const tree = ellipse(x, 104, r, r * 0.8, 14);
		dab(s, tree, MINT);
		marks.push(onAccent(s, () => loop(s, tree, 0.9)));
	}
	for (let x = 4; x < 200; x += 24) around(s, [x, 124], [x, 140], stack, 1.2);
	around(s, [0, 128], [200, 128], stack, 0.8);
	around(s, [0, 134], [200, 134], stack, 0.8);
	if (!stack) {
		// The haystack she missed, far off.
		const far: P[] = [[160, 120], [162, 110], [168, 104], [174, 110], [176, 120]];
		dab(s, far, STRAW);
		marks.push(onAccent(s, () => loop(s, far, 1)));
		return finish(s, '0 0 200 260', [], marks.join(''));
	}
	dab(s, stack, STRAW);
	marks.push(onAccent(s, () => {
		loop(s, stack, 1.6);
		const rnd = seeded(7931);
		for (let i = 0; i < 70; i++) {
			const x = 40 + rnd() * 120;
			const y = 136 + rnd() * 100;
			if (!inside([x, y - 8], stack)) continue;
			const tilt = (x - 100) * 0.06;
			draw(s, [[x, y], [x + tilt + 1.5, y - 7]], 0.5);
		}
		shade(s, [[124, 140], [146, 160], [160, 198], [164, 236], [130, 236]], -0.9, 2.4);
	}));
	shade(s, [[30, 240], [170, 240], [178, 246], [22, 246]], -0.2, 1.6);
	return finish(s, '0 0 200 260', [stack], marks.join(''));
}

// Straw thrown up when she lands in it, 80 x 40.
function strawBurst(): string {
	const s = sheet(7951);
	const marks: string[] = [];
	for (const [x, y, a] of [[10, 30, -0.6], [20, 12, -0.3], [34, 4, 0.1], [48, 8, 0.4], [62, 16, 0.7], [70, 30, 1], [28, 24, -0.2], [54, 24, 0.5]] as const) {
		const bit: P[] = [[x, y], [x + Math.cos(a - 1.2) * 7, y + Math.sin(a - 1.2) * 7]];
		marks.push(band(bit, 2, STRAW));
		draw(s, bit, 0.5);
	}
	return finish(s, '0 0 80 40', [], marks.join(''));
}

// The tag that takes her back up to the plane, 76 x 18, pink because it is pressed.
function tag(): string {
	const s = sheet(7961);
	const card: P[] = [[2, 9], [10, 2], [74, 2.5], [74.5, 16], [10, 16.5]];
	dab(s, card, PINK);
	const marks = onAccent(s, () => {
		loop(s, card, 1.2);
		dot(s, 8, 9, 1.2);
	});
	return finish(s, '0 0 76 18', [], marks);
}

write('links-skydive-diver', divers());
write('links-skydive-canopy', canopies());
write('links-skydive-plane', plane());
write('links-skydive-dial', dial());
write('links-skydive-needle', needle());
write('links-skydive-ring', ring());
write('links-skydive-ground', ground());
write('links-skydive-clouds', clouds());
write('links-skydive-field', landing(false));
write('links-skydive-haystack', landing(true));
write('links-skydive-straw', strawBurst());
write('links-skydive-tag', tag());
