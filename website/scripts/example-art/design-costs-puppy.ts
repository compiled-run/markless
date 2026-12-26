// Design choices "what it costs": a front hall with stairs, a puppy left alone in it, and the achievement stickers it earns.
// Run from website/: node --experimental-strip-types scripts/example-art/design-costs-puppy.ts
import { arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { box, finish, frames, part } from './shared-kit.ts';
import { capsule, fill } from './shared-god-kit.ts';

const W = 200;
const H = 250;
const WOOD = '#d9a86c';
const DOOR = '#8fb8a0';
const GLASS = '#cfe6f2';
const MAT = '#c9785a';
const SETTEE = '#b9a3e3';
const CUSHION = '#f7a8c4';
const FUR = '#e8b77a';
const FUR_DARK = '#9c6b3f';
const CREAM = '#fbf3e4';
const PAPER = '#fbf8f0';
const SLIPPER = '#8fb8de';
const POST = '#7f9fd1';
const SKIN = '#e9b48f';
const GOLD = '#ffd84d';

const rot = ([x, y]: P, [cx, cy]: P, deg: number): P => {
	const a = (deg * Math.PI) / 180;
	return [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)];
};

// The hall: wall, floorboards, the front door, a coat hook with the lead, the couch's place, a portrait, the stairs.
const STEP = { x: 9, y: 18, count: 7, foot: [132, 214] as P };
{
	const s = sheet(160001);
	// The wall is the page's own paper and ink, so it darkens with the theme.
	const wall: P[] = [[0, 0], [200, 0], [200, 214], [0, 214]];
	for (let x = 8; x < 200; x += 14) {
		if (x < 64) continue;
		const end = x < 128 ? 204 : Math.min(204, 214 - 40 - (x - 136) * 2);
		draw(s, [[x, 34], [x, end]], 0.35);
	}
	draw(s, [[0, 30], [200, 30]], 0.9);
	draw(s, [[0, 33], [200, 33]], 0.6);
	draw(s, [[100, 0], [100, 16]], 0.9);
	draw(s, [[68, 92], [68, 98], [72, 98]], 1.4);
	draw(s, [[70, 98], [66, 112], [72, 126], [67, 138]], 1.2);
	loop(s, ellipse(67, 141, 3, 4, 12), 1);
	const room = part(s, () => {
		// A lamp hanging from the ceiling.
		const shadeShape: P[] = [[92, 16], [108, 16], [114, 26], [86, 26]];
		fill(s, shadeShape, CUSHION);
		loop(s, shadeShape, 1.1);
		const bulb = ellipse(100, 28, 3, 2.4, 12);
		fill(s, bulb, GOLD);
		loop(s, bulb, 0.8);
		const skirt = box(0, 204, 200, 214);
		fill(s, skirt, CREAM);
		loop(s, skirt, 1);
		const floor: P[] = [[0, 214], [200, 214], [200, 250], [0, 250]];
		fill(s, floor, WOOD);
		loop(s, floor, 1.3);
		for (const y of [224, 236]) draw(s, [[0, y], [200, y]], 0.6);
		for (const [x, y0, y1] of [[40, 214, 224], [110, 214, 224], [170, 214, 224], [70, 224, 236], [150, 224, 236], [20, 236, 250], [120, 236, 250]] as const) draw(s, [[x, y0], [x, y1]], 0.6);
		// The front door, its window and letterbox.
		const door = box(6, 72, 58, 214);
		fill(s, door, DOOR);
		loop(s, door, 1.6);
		loop(s, box(2, 68, 62, 214), 1.2);
		const window: P[] = box(15, 83, 49, 125);
		fill(s, window, GLASS);
		loop(s, window, 1.2);
		loop(s, box(12, 136, 52, 200), 0.8);
		const slot = box(22, 150, 42, 156);
		fill(s, slot, '#d9dcdf');
		loop(s, slot, 0.9);
		dot(s, 51, 162, 2.2);
		// A portrait of the puppy over the couch, in a gold frame: the good dog everyone wants.
		const frame = box(82, 98, 116, 132);
		fill(s, frame, GOLD);
		loop(s, frame, 1.2);
		const canvas = box(86, 102, 112, 128);
		fill(s, canvas, CREAM);
		loop(s, canvas, 0.8);
		const face = ellipse(99, 117, 7, 6.5, 18);
		fill(s, face, FUR);
		loop(s, face, 0.8);
		for (const side of [-1, 1]) {
			const ear: P[] = [[99 + side * 5, 111], [99 + side * 10, 113], [99 + side * 8, 122], [99 + side * 5, 118]];
			fill(s, ear, FUR_DARK);
			loop(s, ear, 0.7);
			dot(s, 99 + side * 2.6, 116, 0.8);
		}
		dot(s, 99, 120, 1.2);
		loop(s, ellipse(99, 104.5, 6, 1.6, 12), 0.7);
		// The stairs: treads and risers climbing to the landing, then the banister.
		const [fx, fy] = STEP.foot;
		const side: P[] = [[fx, fy]];
		for (let i = 0; i < STEP.count; i++) {
			side.push([fx + i * STEP.x, fy - (i + 1) * STEP.y], [fx + (i + 1) * STEP.x, fy - (i + 1) * STEP.y]);
		}
		side.push([200, fy - STEP.count * STEP.y], [200, fy]);
		fill(s, side, WOOD);
		loop(s, side, 1.4);
		for (let i = 0; i < STEP.count; i++) {
			const x = fx + i * STEP.x;
			const y = fy - (i + 1) * STEP.y;
			const tread = box(x - 1, y - 2.5, x + STEP.x + 1, y);
			fill(s, tread, CREAM);
			loop(s, tread, 0.8);
		}
		shade(s, [[fx + 8, fy], [200, fy - 120], [200, fy]], -0.4, 2.8);
		draw(s, [[fx + 4, fy - 40], [200, fy - 40 - (200 - fx - 4) * 2]], 1.8);
		for (let i = 0; i < STEP.count; i++) {
			const x = fx + 4 + i * STEP.x;
			const top = fy - 40 - (x - fx - 4) * 2;
			draw(s, [[x, top], [x, fy - (i + 1) * STEP.y]], 0.9);
		}
		const post = box(fx, fy - 58, fx + 7, fy);
		fill(s, post, WOOD);
		loop(s, post, 1.2);
		loop(s, ellipse(fx + 3.5, fy - 61, 4.5, 3.5, 12), 1.1);
	});
	write('design-costs-puppy-hall', finish(s, `0 0 ${W} ${H}`, [wall], room));
}

// The doormat, drawn over the floor in its own layer so the puppy can stand behind its front edge.
{
	const s = sheet(160002);
	const marks = part(s, () => {
		const mat: P[] = [[2, 0], [62, 0], [64, 10], [0, 10]];
		fill(s, mat, MAT);
		loop(s, mat, 1.1);
		shade(s, mat, -0.6, 1.6);
	});
	write('design-costs-puppy-mat', finish(s, '0 0 64 10', [], marks));
}

// The mail carrier in the door's window, 34 x 42: frame 0 calm with the post, 1 startled, 2 gone and the window empty.
write(
	'design-costs-puppy-mail-carrier',
	frames(160010, 34, 42, 3, (s, x, i) =>
		part(s, () => {
			if (i === 2) return;
			const at = (pts: P[]): P[] => pts.map(([px, py]) => [px + x, py + (i === 1 ? -3 : 0)]);
			const coat = at([[5, 42], [8, 30], [26, 30], [29, 42]]);
			fill(s, coat, POST);
			loop(s, coat, 1);
			const head = at(ellipse(17, 21, 7, 7.5, 20));
			fill(s, head, SKIN);
			loop(s, head, 1);
			const cap = at([[9, 17], [10, 10], [24, 10], [25, 17], [29, 18], [9, 18]]);
			fill(s, cap, POST);
			loop(s, cap, 0.9);
			if (i === 0) {
				dot(s, x + 14.5, 21, 0.8);
				dot(s, x + 19.5, 21, 0.8);
				draw(s, at(arc(17, 25, 2.4, 1.2, 20, 160, 6)), 0.7);
				const letters = at([[22, 32], [33, 30], [34, 38], [23, 40]]);
				fill(s, letters, PAPER);
				loop(s, letters, 0.8);
				draw(s, at([[22, 32], [28, 36], [33, 30]]), 0.5);
			} else {
				loop(s, at(ellipse(14.5, 21, 1.6, 1.9, 8)), 0.7);
				loop(s, at(ellipse(19.5, 21, 1.6, 1.9, 8)), 0.7);
				loop(s, at(ellipse(17, 26.5, 1.7, 2, 8)), 0.7);
				for (const [a, b] of [[[4, 8], [1, 3]], [[30, 8], [33, 3]], [[17, 6], [17, 1]]] as [P, P][]) draw(s, at([a, b]), 0.8);
			}
		}),
	),
);

// The post on the mat after the mail carrier fled, 26 x 10.
{
	const s = sheet(160011);
	const marks = part(s, () => {
		for (const [x, y, r] of [[2, 3, -8], [12, 2, 10]] as const) {
			const letter = [[x, y], [x + 12, y], [x + 12, y + 7], [x, y + 7]].map((p) => rot(p as P, [x + 6, y + 3.5], r));
			fill(s, letter, PAPER);
			loop(s, letter, 0.8);
			draw(s, [letter[0]!, [x + 6, y + 4], letter[1]!].map((p) => p as P), 0.5);
		}
	});
	write('design-costs-puppy-post', finish(s, '0 0 26 10', [], marks));
}

// The hall couch, 64 x 56: frame 0 tidy, 1 the cushion on the floor and fur on the seat.
write(
	'design-costs-puppy-couch',
	frames(160020, 64, 56, 2, (s, x, i) =>
		part(s, () => {
			const at = (pts: P[]): P[] => pts.map(([px, py]) => [px + x, py]);
			const back = at([[6, 8], [58, 8], [60, 30], [4, 30]]);
			fill(s, back, SETTEE);
			loop(s, back, 1.3);
			const seat = at([[2, 28], [62, 28], [62, 40], [2, 40]]);
			fill(s, seat, SETTEE);
			loop(s, seat, 1.3);
			for (const side of [0, 52]) {
				const arm = at([[side, 18], [side + 12, 18], [side + 12, 42], [side, 42]]);
				fill(s, arm, SETTEE);
				loop(s, arm, 1.2);
			}
			shade(s, at([[4, 36], [60, 36], [60, 40], [4, 40]]), -0.3, 1.8);
			for (const lx of [6, 56]) draw(s, at([[lx, 42], [lx, 54]]), 2);
			const cushion = i === 0 ? at([[16, 14], [34, 12], [36, 28], [14, 29]]) : at([[38, 46], [58, 45], [60, 54], [36, 55]]);
			fill(s, cushion, CUSHION);
			loop(s, cushion, 1);
			if (i === 1) for (const [fx, fy] of [[20, 31], [26, 33], [32, 31], [40, 34]] as const) draw(s, at([[fx, fy], [fx + 2, fy - 1.5]]), 0.6);
		}),
	),
);

// The toilet roll on the landing, 22 x 20: frame 0 a full roll, 1 a bare tube.
write(
	'design-costs-puppy-roll',
	frames(160030, 22, 20, 2, (s, x, i) =>
		part(s, () => {
			const r = i === 0 ? 8 : 4;
			const body = [...arc(x + 11, 6, r, 3, 180, 360, 10), ...arc(x + 11, 18, r, 3, 0, 180, 10)];
			fill(s, body, i === 0 ? PAPER : '#d9b88f');
			loop(s, body, 1);
			const top = ellipse(x + 11, 6, r, 3, 16);
			fill(s, top, i === 0 ? PAPER : '#d9b88f');
			loop(s, top, 0.9);
			const hole = ellipse(x + 11, 6, 2.6, 1.2, 10);
			fill(s, hole, '#8c6b4a');
			loop(s, hole, 0.7);
		}),
	),
);

// The paper trail down the stairs, from the landing to the floor.
{
	const s = sheet(160031);
	const [fx, fy] = STEP.foot;
	const marks = part(s, () => {
		const edge: P[] = [];
		for (let i = STEP.count - 1; i >= 0; i--) {
			const x = fx + i * STEP.x;
			const y = fy - (i + 1) * STEP.y;
			edge.push([x + STEP.x - 1, y - 2], [x + 1, y - 2], [x + 1, y + STEP.y - 2]);
		}
		edge.push([fx - 18, fy + 6], [fx - 30, fy + 10]);
		for (let k = 0; k < edge.length - 1; k++) {
			const strip = capsule(edge[k]!, edge[k + 1]!, 2.6);
			fill(s, strip, PAPER);
		}
		for (let k = 0; k < edge.length - 1; k++) draw(s, [edge[k]!, edge[k + 1]!].map(([px, py]) => [px, py - 2.6] as P), 0.6);
		for (let k = 0; k < edge.length - 1; k++) draw(s, [edge[k]!, edge[k + 1]!].map(([px, py]) => [px, py + 2.6] as P), 0.6);
	});
	write('design-costs-puppy-trail', finish(s, `${fx - 34} ${fy - STEP.count * STEP.y - 8} ${200 - fx + 34} ${STEP.count * STEP.y + 22}`, [], marks));
	console.log(`trail box: x ${fx - 34} y ${fy - STEP.count * STEP.y - 8} w ${200 - fx + 34} h ${STEP.count * STEP.y + 22}`);
}

// The slipper at the foot of the stairs, 26 x 12: frame 0 whole, 1 chewed with stuffing out.
write(
	'design-costs-puppy-slipper',
	frames(160040, 26, 12, 2, (s, x, i) =>
		part(s, () => {
			const at = (pts: P[]): P[] => pts.map(([px, py]) => [px + x, py]);
			const sole = at([[2, 10], [22, 10], [25, 7], [22, 4], [6, 4], [1, 7]]);
			fill(s, sole, SLIPPER);
			loop(s, sole, 1);
			const top = at([[12, 4], [22, 3.5], [25, 7], [18, 8], [12, 7]]);
			fill(s, top, '#c7dcf0');
			loop(s, top, 0.8);
			if (i === 1) {
				for (const [cx, cy] of [[6, 2], [10, 0.8], [4, 0.6]] as const) {
					const fluff = ellipse(x + cx, cy + 1.6, 2.2, 1.5, 10);
					fill(s, fluff, PAPER);
					loop(s, fluff, 0.6);
				}
				draw(s, at([[3, 6], [5, 5], [6, 7], [8, 5], [9, 7]]), 0.7);
			}
		}),
	),
);

type Pose = 'sit' | 'run' | 'bark' | 'chew' | 'lie' | 'guilty' | 'carry';

/** The puppy, facing right, drawn at twice its 44 x 36 units into an 88 x 72 frame at x. */
function puppy(s: Sheet, x: number, pose: Pose) {
	const M = ([px, py]: P): P => [px * 2 + x, py * 2];
	const at = (pts: P[]): P[] => pts.map(M);
	const leg = (a: P, b: P, w = 2.6) => {
		const shape = capsule(M(a), M(b), w * 2);
		fill(s, shape, FUR);
		loop(s, shape, 0.9);
	};
	// Body centre, tilt, head centre, head tilt, ear lift, legs, tail end.
	const P: Record<Pose, { body: P; tilt: number; head: P; nod: number; ears: number; legs: [P, P][]; tail: P; mouth: 'shut' | 'open' | 'tongue' | 'flat'; eyes: 'open' | 'shut' | 'side' }> = {
		sit: { body: [20, 23], tilt: -28, head: [31, 11], nod: 0, ears: 0, legs: [[[26, 26], [28, 34]], [[22, 27], [23, 34]], [[12, 29], [18, 34]]], tail: [5, 22], mouth: 'tongue', eyes: 'open' },
		run: { body: [20, 22], tilt: 0, head: [34, 15], nod: 10, ears: -6, legs: [[[28, 25], [36, 31]], [[25, 26], [31, 33]], [[13, 26], [5, 31]], [[11, 25], [8, 33]]], tail: [3, 15], mouth: 'open', eyes: 'open' },
		bark: { body: [22, 20], tilt: -55, head: [30, 7], nod: -20, ears: -8, legs: [[[27, 14], [34, 12]], [[25, 16], [33, 17]], [[18, 27], [17, 34]], [[14, 27], [12, 34]]], tail: [8, 24], mouth: 'open', eyes: 'open' },
		chew: { body: [18, 22], tilt: 16, head: [32, 26], nod: 30, ears: 4, legs: [[[26, 26], [33, 32]], [[23, 27], [29, 34]], [[11, 23], [10, 33]], [[8, 22], [6, 32]]], tail: [3, 8], mouth: 'flat', eyes: 'shut' },
		lie: { body: [20, 27], tilt: 0, head: [35, 24], nod: 12, ears: 6, legs: [[[28, 30], [40, 32]], [[12, 30], [3, 32]]], tail: [2, 26], mouth: 'flat', eyes: 'shut' },
		guilty: { body: [20, 25], tilt: -18, head: [31, 18], nod: 22, ears: 10, legs: [[[26, 28], [28, 34]], [[22, 29], [23, 34]], [[12, 30], [18, 34]]], tail: [7, 32], mouth: 'flat', eyes: 'side' },
		carry: { body: [20, 22], tilt: 0, head: [34, 15], nod: 10, ears: -6, legs: [[[28, 25], [36, 31]], [[25, 26], [31, 33]], [[13, 26], [5, 31]], [[11, 25], [8, 33]]], tail: [3, 15], mouth: 'flat', eyes: 'open' },
	};
	const p = P[pose];
	// The tail, then the far legs, the body, the near legs.
	const tailBase = rot([p.body[0] - 10, p.body[1] - 1], p.body, p.tilt);
	const tail = capsule(M(tailBase), M(p.tail), 3.2);
	fill(s, tail, FUR);
	loop(s, tail, 0.8);
	p.legs.forEach(([a, b]) => leg(a, b));
	const bodyShape = ellipse(p.body[0], p.body[1], 12, 7, 24).map((pt) => rot(pt, p.body, p.tilt));
	fill(s, at(bodyShape), FUR);
	loop(s, at(bodyShape), 1.3);
	const patch = ellipse(p.body[0] - 2, p.body[1] - 3, 5, 3, 14).map((pt) => rot(pt, p.body, p.tilt));
	fill(s, at(patch), FUR_DARK);
	const chest = ellipse(p.body[0] + 7, p.body[1] + 2, 4, 4, 12).map((pt) => rot(pt, p.body, p.tilt));
	fill(s, at(chest), CREAM);
	for (const [, b] of p.legs) dot(s, ...M([b[0] + 1, b[1] + 0.8]), 2.6);
	// The head: skull, snout, nose, eye, the floppy ear on top.
	const [hx, hy] = p.head;
	const skull = ellipse(hx, hy, 7.5, 7, 22).map((pt) => rot(pt, [hx, hy], p.nod));
	fill(s, at(skull), FUR);
	loop(s, at(skull), 1.2);
	const snout = ellipse(hx + 6.5, hy + 2.5, 5, 3.6, 16).map((pt) => rot(pt, [hx, hy], p.nod));
	fill(s, at(snout), '#f3d2a4');
	loop(s, at(snout), 0.7);
	const nose = rot([hx + 11, hy + 1.2], [hx, hy], p.nod);
	dot(s, ...M(nose), 2.8);
	const eye = rot([hx + 2, hy - 1.6], [hx, hy], p.nod);
	if (p.eyes === 'open') dot(s, ...M(eye), 2.1);
	else if (p.eyes === 'shut') draw(s, at(arc(eye[0], eye[1], 1.7, 1, 20, 160, 6)), 0.8);
	else {
		dot(s, ...M([eye[0] - 0.9, eye[1] - 0.4]), 1.8);
		draw(s, at([[eye[0] - 2.4, eye[1] - 3.2], [eye[0] + 1.6, eye[1] - 2.2]]), 0.7);
		// A worried bead of sweat.
		const drop = at(ellipse(hx - 6, hy - 6, 1.2, 1.8, 10));
		fill(s, drop, GLASS);
		loop(s, drop, 0.6);
	}
	const mouth = rot([hx + 7, hy + 5.6], [hx, hy], p.nod);
	if (p.mouth === 'open') {
		const jaw = [rot([hx + 4, hy + 5], [hx, hy], p.nod), rot([hx + 11, hy + 8.5], [hx, hy], p.nod), rot([hx + 5, hy + 8], [hx, hy], p.nod)];
		fill(s, at(jaw), '#c9614f');
		loop(s, at(jaw), 0.8);
	} else if (p.mouth === 'tongue') {
		const tongue = ellipse(mouth[0], mouth[1] + 1.6, 1.6, 2.4, 10);
		fill(s, at(tongue), CUSHION);
		loop(s, at(tongue), 0.6);
	} else draw(s, at([[mouth[0] - 2, mouth[1]], [mouth[0] + 2, mouth[1] - 0.4]]), 0.7);
	if (pose === 'carry') {
		const tube = [rot([hx + 9, hy + 4], [hx, hy], p.nod), rot([hx + 14, hy + 4], [hx, hy], p.nod), rot([hx + 14, hy + 9], [hx, hy], p.nod), rot([hx + 9, hy + 9], [hx, hy], p.nod)];
		fill(s, at(tube), PAPER);
		loop(s, at(tube), 0.7);
	}
	const earRoot = rot([hx - 2, hy - 5], [hx, hy], p.nod);
	const ear: P[] = [earRoot, rot([hx - 7, hy - 4 + p.ears * 0.3], [hx, hy], p.nod), rot([hx - 8, hy + 5 + p.ears], [hx, hy], p.nod), rot([hx - 3, hy + 3 + p.ears * 0.6], [hx, hy], p.nod)];
	fill(s, at(ear), FUR_DARK);
	loop(s, at(ear), 0.9);
	if (pose === 'bark') for (const k of [0, 1, 2]) draw(s, at(arc(hx + 13, hy + 6, 2.5 + k * 2.4, 3 + k * 2.4, -50, 30, 6)), 0.7);
}

const POSES: Pose[] = ['sit', 'run', 'bark', 'chew', 'lie', 'guilty', 'carry'];
write('design-costs-puppy-puppy', frames(160050, 88, 72, POSES.length, (s, x, i) => part(s, () => puppy(s, x, POSES[i]!))));

// The sticker icons, 20 x 20 each: a bitten slipper, a toilet paper roll, a couch, an envelope with a bark.
write(
	'design-costs-puppy-icons',
	frames(160060, 20, 20, 4, (s, x, i) =>
		part(s, () => {
			const at = (pts: P[]): P[] => pts.map(([px, py]) => [px + x, py]);
			const badge = ellipse(x + 10, 10, 9.2, 9.2, 26);
			fill(s, badge, GOLD);
			loop(s, badge, 1.1);
			if (i === 0) {
				const sole = at([[3.5, 13], [16, 13], [17.5, 10.5], [15, 8], [5, 8], [3, 10.5]]);
				fill(s, sole, SLIPPER);
				loop(s, sole, 0.8);
				draw(s, at([[4, 10], [5.5, 8.5], [7, 10], [8.5, 8.5]]), 0.6);
			} else if (i === 1) {
				const roll = at([[6, 5], [14, 5], [14, 13], [6, 13]]);
				fill(s, roll, PAPER);
				loop(s, roll, 0.8);
				loop(s, at(ellipse(10, 5, 4, 1.3, 10)), 0.6);
				draw(s, at([[14, 11], [16, 15], [12, 16]]), 0.7);
			} else if (i === 2) {
				const seat = at([[3, 9], [17, 9], [17, 14], [3, 14]]);
				fill(s, seat, SETTEE);
				loop(s, seat, 0.8);
				loop(s, at([[5, 5], [15, 5], [15, 9], [5, 9]]), 0.7);
				draw(s, at([[4, 14], [4, 16]]), 1);
				draw(s, at([[16, 14], [16, 16]]), 1);
			} else {
				const envelope = at([[4, 7], [16, 7], [16, 14], [4, 14]]);
				fill(s, envelope, PAPER);
				loop(s, envelope, 0.8);
				draw(s, at([[4, 7], [10, 11], [16, 7]]), 0.6);
				for (const k of [0, 1]) draw(s, at(arc(17, 5, 2 + k * 1.8, 2 + k * 1.8, -60, 20, 5)), 0.6);
			}
		}),
	),
);

// One sticker's card, 92 x 30: cream paper, a wobbly ink border, a corner peeling up.
{
	const s = sheet(160070);
	const marks = part(s, () => {
		const card = roundRect(1.5, 1.5, 90.5, 28.5, 6);
		fill(s, card, '#fff6d6');
		loop(s, card, 1.3);
		const peel: P[] = [[84, 28.5], [90.5, 22], [86, 23]];
		fill(s, peel, '#e9dcb8');
		loop(s, peel, 0.7);
	});
	write('design-costs-puppy-sticker', finish(s, '0 0 92 30', [], marks));
}

// The sticker sheet the achievements settle on: four dashed spaces on a card, 200 x 80.
{
	const s = sheet(160080);
	const marks = part(s, () => {
		const card = roundRect(3, 3, 197, 77, 7);
		fill(s, card, PAPER);
		loop(s, card, 1.4);
		for (const [x0, y0] of [[6, 7], [102, 7], [6, 42], [102, 42]] as const) {
			const edge: P[] = [[x0 + 2, y0 + 2], [x0 + 90, y0 + 2], [x0 + 90, y0 + 30], [x0 + 2, y0 + 30], [x0 + 2, y0 + 2]];
			for (let k = 0; k < edge.length - 1; k++) {
				const [ax, ay] = edge[k]!;
				const [bx, by] = edge[k + 1]!;
				const length = Math.hypot(bx - ax, by - ay);
				for (let d = 1; d < length - 2; d += 6) {
					const t0 = d / length;
					const t1 = Math.min(1, (d + 3.2) / length);
					draw(s, [[ax + (bx - ax) * t0, ay + (by - ay) * t0], [ax + (bx - ax) * t1, ay + (by - ay) * t1]], 0.6);
				}
			}
		}
	});
	write('design-costs-puppy-sheet', finish(s, '0 0 200 80', [], marks));
}
