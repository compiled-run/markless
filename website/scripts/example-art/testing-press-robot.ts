// The robot player for Testing "a test catches a broken button": a living-room corner with a TV showing an ad, and a robot with a power button on its chest, a telescoping arm, five faces and a thumbs up.
// Run from website/: node --experimental-strip-types scripts/example-art/testing-press-robot.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const TEAL = '#a9d8d2';
const STEEL = '#c3c9d6';
const FACE = '#eef6e8';
const SCREEN = '#dcefee';
const CASE = '#b9b4a8';
const WOOD = '#e8c39e';
const BUN = '#f2b880';
const PATTY = '#b07a4a';
const LEAF = '#9fd08a';
const RED = '#ff6b6b';
const GLOVE = '#f4f1ea';
const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const shift = (pts: P[], dx: number, dy: number): P[] => pts.map(([x, y]) => [x + dx, y + dy] as P);
const turn = (pts: P[], [cx, cy]: P, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	return pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)] as P);
};

function star(cx: number, cy: number, r: number, inner: number, points: number): P[] {
	return Array.from({ length: points * 2 }, (_, i) => {
		const a = (i * Math.PI) / points - Math.PI / 2;
		const k = i % 2 ? inner : r;
		return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as P;
	});
}

function sparkle(s: Sheet, x: number, y: number, r: number) {
	draw(s, [[x - r, y], [x + r, y]], 0.9);
	draw(s, [[x, y - r], [x, y + r]], 0.9);
}

// The room is 244 x 176: floor at y 160, a TV whose glass is 10..124 x 18..100 on a console, a plant, a wall socket.
function room(): string {
	const s = sheet(7101);
	const shell = roundRect(4, 12, 130, 106, 5);
	const glass = roundRect(10, 18, 124, 100, 3);
	const neck = box(60, 106, 74, 111);
	const foot: P[] = [[44, 116], [50, 111], [84, 111], [90, 116]];
	const top = roundRect(6, 116, 130, 121, 1.5);
	const cabinet = box(10, 121, 126, 154);
	const legs = [box(14, 154, 19, 160), box(117, 154, 122, 160)];
	const doors = [roundRect(14, 125, 48, 150, 1.5), roundRect(88, 125, 122, 150, 1.5)];
	const shelf = box(52, 125, 84, 150);
	const consoleBox = roundRect(55, 139, 81, 150, 1.5);
	const pot: P[] = [[133, 145], [149, 145], [147, 160], [135, 160]];
	const burst = star(66, 42, 21, 14, 12);
	const bunTop: P[] = [...arc(66, 44, 17, 12, 180, 360, 14), [83, 46], [49, 46]];
	const patty = roundRect(49, 48, 83, 54, 3);
	const bunBottom = roundRect(50, 54, 82, 59, 2.5);
	const plate = roundRect(229, 132, 241, 148, 2);
	const plug = roundRect(232, 138, 238, 145, 1);
	const marks = onAccent(s, () => {
		dab(s, shell, CASE);
		dab(s, glass, SCREEN);
		dab(s, neck, CASE);
		dab(s, foot, CASE);
		dab(s, top, WOOD);
		dab(s, cabinet, WOOD);
		for (const leg of legs) dab(s, leg, WOOD);
		dab(s, consoleBox, STEEL);
		dab(s, pot, '#e0a07a');
		dab(s, burst, YELLOW);
		dab(s, bunTop, BUN);
		dab(s, patty, PATTY);
		dab(s, bunBottom, BUN);
		dab(s, plate, GLOVE);
		dab(s, plug, STEEL);
		loop(s, shell, 1.8);
		loop(s, glass, 1.3);
		loop(s, neck, 1.3);
		loop(s, foot, 1.5);
		loop(s, top, 1.4);
		loop(s, cabinet, 1.6);
		for (const leg of legs) loop(s, leg, 1.2);
		for (const door of doors) loop(s, door, 1.1);
		dot(s, 44, 137, 1.2);
		dot(s, 92, 137, 1.2);
		loop(s, shelf, 0.9);
		shade(s, box(53, 126, 83, 138), -0.9, 2.2);
		loop(s, consoleBox, 1.1);
		draw(s, [[59, 143], [71, 143]], 0.8);
		dot(s, 77, 145, 0.9);
		loop(s, pot, 1.2);
		loop(s, burst, 0.8);
		loop(s, bunTop, 1.2);
		loop(s, patty, 1.1);
		loop(s, bunBottom, 1.1);
		const lettuce: P[] = Array.from({ length: 13 }, (_, i) => [48 + i * 3, 47.5 + (i % 2 ? 1.6 : -0.6)] as P);
		draw(s, lettuce, 1.1);
		for (const [x, y] of [[58, 38], [66, 35], [74, 38], [62, 41], [71, 41]] as P[]) dot(s, x, y, 0.7);
		sparkle(s, 36, 28, 3.5);
		sparkle(s, 98, 30, 4.5);
		sparkle(s, 102, 54, 2.5);
		shade(s, box(6, 98, 128, 104), -0.9, 2.4);
		shade(s, box(12, 141, 124, 152), -0.9, 3);
		dot(s, 118, 102, 1.1);
		loop(s, plate, 1.1);
		loop(s, plug, 1);
	});
	// The plant's leaves stay pastel on the paper; the cable, floor and shadow are plain ink.
	const leaves: P[][] = [
		[[140, 145], [131, 130], [129, 118], [136, 126], [141, 144]],
		[[141, 145], [141, 124], [144, 112], [146, 127], [142, 145]],
		[[142, 145], [151, 132], [155, 122], [154, 135], [143, 145]],
	];
	const leafMarks = onAccent(s, () => {
		for (const leaf of leaves) {
			dab(s, leaf, LEAF);
			loop(s, leaf, 1);
		}
	});
	// The robot's speech bubble on the wall, its tail toward the head: x 4..154, y -37..1 in this box.
	const bubble: P[] = [
		...arc(10, -31, 6, 6, 180, 270, 5),
		...arc(148, -31, 6, 6, 270, 360, 5),
		...arc(148, -5, 6, 6, 0, 90, 5),
		[146, 1], [160, 30], [134, 1],
		...arc(10, -5, 6, 6, 90, 180, 5),
	];
	loop(s, bubble, 1.4);
	// The floor runs down to y 200: boards, a rug, and a game controller the robot has no use for.
	const rug = ellipse(112, 181, 92, 11, 40);
	const pad: P[] = [...arc(52, 182, 7, 5, 90, 270, 8), ...arc(68, 182, 7, 5, 270, 450, 8)];
	const padMarks = onAccent(s, () => {
		dab(s, rug, '#c9b8e8');
		loop(s, rug, 1.1);
		loop(s, ellipse(112, 181, 84, 8.5, 40), 0.7);
		dab(s, pad, STEEL);
		loop(s, pad, 1.2);
		draw(s, [[49, 182], [55, 182]], 1);
		draw(s, [[52, 179], [52, 185]], 1);
		dot(s, 66, 180.5, 1.2);
		dot(s, 70, 183, 1.2);
	});
	draw(s, [[60, 178], [64, 170], [66, 162], [67, 150]], 0.9);
	draw(s, [[0, 160], [244, 160.4]], 1.4);
	for (const [y, from, to] of [[166, 0, 244], [176, 0, 18], [176, 208, 244], [190, 0, 14], [190, 212, 244]] as [number, number, number][]) draw(s, [[from, y], [to, y + 0.3]], 0.8);
	for (const x of [34, 102, 170, 222]) draw(s, [[x, 160.5], [x - 1, 166]], 0.7);
	for (const x of [6, 226, 236]) draw(s, [[x, 166.5], [x - 1, 176]], 0.7);
	shade(s, ellipse(194, 162, 30, 2.6, 18), -0.9, 2.2);
	draw(s, [[222, 140], [227, 152], [233, 157], [239, 155], [236, 148], [235, 145]], 1.2);
	return finish(s, '0 -40 244 240', [bubble, shell, neck, foot, top, cabinet, ...legs, pot, plate, ...leaves, rug], padMarks + marks + leafMarks);
}

// The body is drawn where it stands in the room; its box is 150..244 x 4..160.
function body(): string {
	const s = sheet(7201);
	const neck = box(187, 76, 201, 87);
	const torso = roundRect(162, 84, 226, 137, 7);
	const hips = roundRect(176, 135, 212, 141, 2);
	const legs = [roundRect(177, 139, 189, 154, 2), roundRect(199, 139, 211, 154, 2)];
	const feet = [roundRect(170, 151, 191, 160, 3.5), roundRect(197, 151, 218, 160, 3.5)];
	const marks = onAccent(s, () => {
		dab(s, neck, STEEL);
		dab(s, torso, TEAL);
		dab(s, hips, STEEL);
		for (const leg of legs) dab(s, leg, STEEL);
		for (const foot of feet) dab(s, foot, TEAL);
		loop(s, neck, 1.2);
		for (const y of [79, 83]) draw(s, [[188, y], [200, y]], 0.8);
		loop(s, hips, 1.1);
		for (const leg of legs) loop(s, leg, 1.2);
		for (const foot of feet) loop(s, foot, 1.4);
		loop(s, torso, 1.8);
		loop(s, ellipse(194, 108, 14, 14, 24), 1.3);
		for (const [x, y] of [[168, 90], [220, 90], [168, 131], [220, 131]] as P[]) dot(s, x, y, 1);
		for (const y of [124, 127.5, 131]) draw(s, [[184, y], [204, y]], 0.9);
		shade(s, box(164, 128, 224, 135), -0.9, 2.3);
		shade(s, box(179, 147, 187, 153), -0.9, 2);
		shade(s, box(201, 147, 209, 153), -0.9, 2);
		for (const [x, y] of [[160, 94], [228, 94]] as P[]) {
			dab(s, ellipse(x, y, 5.5, 5.5, 16), STEEL);
			loop(s, ellipse(x, y, 5.5, 5.5, 16), 1.2);
		}
	});
	return finish(s, '150 4 94 156', [neck, torso, hips, ...legs, ...feet], marks);
}

// The head, one frame per face: waiting, pressing, reading, passed, failed. A frame is 72 x 80 from (158, 4).
const BULB = ['#ece4d3', '#ffb347', '#ffb347', '#7fd47a', RED];

function face(s: Sheet, frame: number) {
	const ox = frame * 72 - 158;
	const at = (pts: P[]) => shift(pts, ox, -4);
	const head = at(roundRect(164, 30, 224, 80, 9));
	const ears = [at(roundRect(158, 45, 165, 65, 2)), at(roundRect(223, 45, 230, 65, 2))];
	const screen = at(roundRect(171, 37, 217, 72, 6));
	const bulb = at(ellipse(194, 12, 5.2, 5.2, 16));
	const shapes = [head, ...ears, bulb];
	const marks = onAccent(s, () => {
		for (const ear of ears) dab(s, ear, STEEL);
		dab(s, head, TEAL);
		dab(s, screen, FACE);
		dab(s, bulb, BULB[frame]!);
		for (const ear of ears) loop(s, ear, 1.2);
		draw(s, at([[194, 30], [194.4, 17]]), 1.6);
		loop(s, bulb, 1.2);
		loop(s, head, 1.8);
		loop(s, screen, 1.3);
		shade(s, at(box(166, 74, 222, 78)), -0.9, 2.2);
		dot(s, ox + 169, 29, 0.9);
		dot(s, ox + 219, 29, 0.9);
		const eyes: P[] = [[183, 52], [205, 52]];
		const glow = () => {
			for (const deg of [200, 240, 300, 340]) {
				const a = (deg * Math.PI) / 180;
				draw(s, at([[194 + Math.cos(a) * 7.5, 12 + Math.sin(a) * 7.5], [194 + Math.cos(a) * 10.5, 12 + Math.sin(a) * 10.5]]), 1);
			}
		};
		if (frame === 0) {
			for (const [x, y] of eyes) {
				loop(s, at(ellipse(x, y, 4.6, 5.6, 16)), 1.2);
				dot(s, ox + x - 1.8, y - 3.2, 2.1);
			}
			draw(s, at(arc(194, 59, 5, 3, 20, 160, 8)), 1.2);
		}
		if (frame === 1) {
			for (const [x, y] of eyes) {
				loop(s, at([[x - 4.6, y - 1], [x + 4.6, y - 2.5], [x + 4.6, y + 2.5], [x - 4.6, y + 3]]), 1.1);
				dot(s, ox + x - 2.2, y - 3.4, 1.8);
			}
			draw(s, at([[178, 44], [187, 47]]), 1.4);
			draw(s, at([[210, 44], [201, 47]]), 1.4);
			draw(s, at([[188, 63], [199, 63]]), 1.3);
			const tongue = at(arc(197, 63.5, 2.4, 3, 0, 180, 8));
			dab(s, tongue, PINK);
			loop(s, tongue, 0.9);
			glow();
		}
		if (frame === 2) {
			for (const [x, y] of eyes) {
				loop(s, at(ellipse(x, y, 5, 6.2, 16)), 1.2);
				dot(s, ox + x - 2.4, y - 5.4, 2.2);
			}
			loop(s, at(ellipse(194, 63, 2.4, 2.6, 10)), 1.1);
			glow();
		}
		if (frame === 3) {
			for (const [x, y] of eyes) draw(s, at(arc(x, y + 2, 5, 5, 200, 340, 8)), 1.6);
			const grin: P[] = [...arc(194, 60, 8, 7, 0, 180, 12)];
			dab(s, at(grin), PINK);
			loop(s, at(grin), 1.3);
			for (const x of [177, 211]) dab(s, at(ellipse(x, 60, 3, 1.6, 10)), PINK);
			glow();
		}
		if (frame === 4) {
			for (const [x, y] of eyes) {
				draw(s, at([[x - 4, y - 4], [x + 4, y + 4]]), 1.6);
				draw(s, at([[x + 4, y - 4], [x - 4, y + 4]]), 1.6);
			}
			draw(s, at([[185, 64], [188, 61], [191, 64], [194, 61], [197, 64], [200, 61], [203, 64]]), 1.3);
			for (const [a, b] of [[[184, 8], [178, 4]], [[204, 8], [210, 4]], [[186, 15], [180, 17]], [[202, 15], [208, 17]]] as [P, P][]) {
				draw(s, at([a, b]), 1.1);
			}
		}
	});
	return { shapes, marks };
}

function head(): string {
	const s = sheet(7301);
	let shapes: P[][] = [];
	let marks = '';
	for (let frame = 0; frame < 5; frame++) {
		const done = face(s, frame);
		shapes = [...shapes, ...done.shapes];
		marks += done.marks;
	}
	return finish(s, '0 0 360 80', shapes, marks);
}

// The upper arm lies along +x from its shoulder at (0, 0) and is 18 long; the forearm slides out of it.
function upper(): string {
	const s = sheet(7401);
	const tube: P[] = [...arc(0, 0, 5, 5, 90, 270, 10), [18, -4.4], [19.5, -3], [19.5, 3], [18, 4.4]];
	const marks = onAccent(s, () => {
		dab(s, tube, TEAL);
		loop(s, tube, 1.5);
		loop(s, ellipse(0, 0, 2.2, 2.2, 12), 1);
		draw(s, [[16.5, -4.2], [16.5, 4.2]], 0.9);
		shade(s, box(3, 1.4, 15, 4), -0.9, 1.8);
	});
	return finish(s, '-6 -6 27 12', [tube], marks);
}

// The forearm: a steel tube from x 0 to 20, then a glove whose pointing fingertip is at x 33.
function fore(): string {
	const s = sheet(7501);
	const tube = box(0, -2.6, 20, 2.6);
	const palm = roundRect(18.5, -4.6, 27.5, 4.8, 3);
	const finger = roundRect(26, -1.7, 33, 1.7, 1.7);
	const thumb = roundRect(21, -7, 25, -3.4, 1.6);
	const marks = onAccent(s, () => {
		dab(s, tube, STEEL);
		dab(s, palm, GLOVE);
		dab(s, finger, GLOVE);
		dab(s, thumb, GLOVE);
		loop(s, tube, 1.1);
		for (const x of [7, 13]) draw(s, [[x, -2.4], [x, 2.4]], 0.6);
		loop(s, thumb, 0.9);
		loop(s, palm, 1.2);
		loop(s, finger, 1);
		draw(s, [[22, 1.5], [26, 1.6]], 0.6);
		draw(s, [[22, 3.4], [26, 3.5]], 0.6);
	});
	return finish(s, '-1 -8 35 15', [tube, palm, finger, thumb], marks);
}

// The far arm, 24 x 78 from (220, 56): hanging down, then a thumbs up.
function wave(): string {
	const s = sheet(7601);
	const shoulder: P = [228, 94];
	let shapes: P[][] = [];
	let marks = '';
	for (const frame of [0, 1]) {
		const at = (pts: P[]) => shift(pts, frame * 24 - 220, -56);
		const deg = frame ? -165 : 0;
		const arm = at(turn(roundRect(224, 92, 232, 116, 3.5), shoulder, deg));
		const fist = at(turn(roundRect(222.5, 114, 233.5, 124, 3.5), shoulder, deg));
		const thumb = frame
			? at(roundRect(232.5, 59, 236.5, 66.5, 1.8))
			: at(roundRect(221, 115, 224.5, 121, 1.6));
		shapes = [...shapes, arm, fist, thumb];
		marks += onAccent(s, () => {
			dab(s, arm, TEAL);
			dab(s, fist, GLOVE);
			dab(s, thumb, GLOVE);
			loop(s, arm, 1.4);
			loop(s, thumb, 0.9);
			loop(s, fist, 1.2);
			dab(s, at(ellipse(228, 94, 5.5, 5.5, 16)), STEEL);
			loop(s, at(ellipse(228, 94, 5.5, 5.5, 16)), 1.2);
		});
	}
	return finish(s, '0 0 48 78', shapes, marks);
}

// A puff of steam, 20 x 14.
function steam(): string {
	const s = sheet(7701);
	const puff: P[] = [...arc(6, 9, 5, 4.4, 90, 260, 8), ...arc(10, 5, 5, 4.4, 180, 360, 8), ...arc(14.5, 9, 4.6, 4.2, 280, 450, 8)];
	const marks = onAccent(s, () => {
		dab(s, puff, '#f4f4f4');
		loop(s, puff, 1.1);
		draw(s, arc(10, 8, 2.4, 1.6, 200, 340, 6), 0.7);
	});
	return finish(s, '0 0 20 14', [puff], marks);
}

// The power button on the chest, 24 x 24: a pink cap with the power sign.
function power(): string {
	const s = sheet(7801);
	const cap = ellipse(12, 12, 10.5, 10.5, 24);
	const marks = onAccent(s, () => {
		dab(s, cap, PINK);
		loop(s, cap, 1.5);
		draw(s, arc(12, 12.6, 5.2, 5.2, -50, 230, 14), 1.4);
		draw(s, [[12, 5.2], [12, 11.4]], 1.5);
		draw(s, arc(12, 12, 8, 8, 200, 250, 5), 0.8);
	});
	return finish(s, '0 0 24 24', [cap], marks);
}

write('robot-player-room', room());
write('robot-player-body', body());
write('robot-player-head', head());
write('robot-player-upper', upper());
write('robot-player-fore', fore());
write('robot-player-wave', wave());
write('robot-player-steam', steam());
write('robot-player-power', power());
