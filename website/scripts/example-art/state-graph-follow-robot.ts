// The question robot for The state graph "a change updates only the parts that show it": the room with its card stand and speech bubble, the robot in three looks (resting, talking with its mouth shut, talking with it lit), its raised arm, and a punch card.
// Run from website/: node --experimental-strip-types scripts/example-art/state-graph-follow-robot.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 320 with the floor at y 302. The robot stands at x 14 to 128, its head slot on top at y 126.
const FLOOR = 302;
const WOOD = '#e3c08a';
const TIN = BLUE;
const CARD = PINK;
export const BOT = { x: 4, y: 92, width: 132, height: 212 };
export const ARM = { x: 100, y: 196, width: 40, height: 60, pivot: [110, 206] };
export const SHELF = { x: 140, top: 176, step: 30 };

function room(): string {
	const s = sheet(11001);
	draw(s, [[0, FLOOR], [240, FLOOR + 0.5]], 1.8);
	shade(s, box(0, FLOOR + 1.5, 240, 320), 0.6, 4);
	draw(s, [[0, 262], [6, 262]], 0.9);
	draw(s, [[132, 262], [240, 262.5]], 0.9);

	// The speech bubble, upper right, its tail pointing down at the robot's mouth.
	const bubble: P[] = roundRect(126, 8, 236, 150, 14);
	const tail: P[] = [[140, 146], [114, 176], [158, 147]];
	const outline: P[] = [
		[140, 8], [222, 8], ...arc(222, 22, 14, 14, 270, 360, 6), [236, 136], ...arc(222, 136, 14, 14, 0, 90, 6),
		[158, 150], [114, 176], [140, 150], ...arc(140, 136, 14, 14, 90, 180, 6), [126, 22], ...arc(140, 22, 14, 14, 180, 270, 6),
	];
	loop(s, outline, 1.6);
	shade(s, [[236, 30], [239, 33], [239, 140], [228, 153], [222, 150], [236, 136]], -0.9, 1.6);

	// The stand the question cards wait on: four wooden ledges, stepped up toward the back.
	const ledges: P[][] = [];
	for (let k = 0; k < 4; k++) {
		const y = SHELF.top + k * SHELF.step + 26;
		ledges.push(box(136, y, 240, y + 4));
	}
	const side: P[] = [[236, SHELF.top + 20], [240, SHELF.top + 20], [240, FLOOR], [236, FLOOR]];
	for (const ledge of ledges) dab(s, ledge, WOOD);
	dab(s, side, WOOD);
	const wood = onAccent(s, () => {
		for (const ledge of ledges) {
			loop(s, ledge, 1.2);
			draw(s, [[150, ledge[0]![1] + 2], [176, ledge[0]![1] + 2.2]], 0.5);
		}
		loop(s, side, 1.2);
	});
	for (const x of [138, 234]) draw(s, [[x, SHELF.top + 34], [x, FLOOR]], 1.3);

	// A wall plug, the robot's cable running to it behind the stand.
	loop(s, roundRect(4, 228, 18, 246, 2), 1.1);
	dot(s, 9, 237, 1);
	dot(s, 13, 237, 1);
	draw(s, [[11, 246], [12, 260], [20, 290], [32, 298]], 1.1);
	return finish(s, '0 0 240 320', [bubble, tail], wood);
}

type Look = 'rest' | 'shut' | 'lit';

// The robot in scene units; `look` picks its eyes, mouth and antenna light.
function robot(look: Look): string {
	const s = sheet(12001);
	const talking = look !== 'rest';
	const head = roundRect(18, 126, 122, 188, 10);
	const torso = roundRect(32, 196, 108, 268, 8);
	const treads = roundRect(28, 282, 112, FLOOR, 8);
	const legs = [box(46, 266, 58, 284), box(82, 266, 94, 284)];
	const ears = [ellipse(16, 157, 5, 9, 16), ellipse(124, 157, 5, 9, 16)];
	const neck = box(62, 186, 78, 198);
	const arm: P[] = [[28, 204], [36, 210], [26, 246], [18, 244]];
	const solid = [head, torso, treads, ...legs, ...ears, neck, arm];
	for (const part of [head, torso, ...ears, arm]) dab(s, part, TIN);
	for (const part of [treads, ...legs, neck]) dab(s, part, '#b9c6d2');
	const eyes: P[] = [[46, 152], [94, 152]];
	if (talking) for (const [x, y] of eyes) dab(s, ellipse(x, y, 10, 10, 20), YELLOW);
	else for (const [x, y] of eyes) dab(s, ellipse(x, y, 10, 10, 20), '#f4f1ea');
	if (look === 'lit') dab(s, roundRect(52, 167, 88, 181, 3), YELLOW);
	if (talking) dab(s, ellipse(9, 108, 4.5, 4.5, 12), YELLOW);
	dab(s, roundRect(50, 206, 90, 228, 3), '#c4dcb4');

	// The antenna and the pincer stand off the tin, so they are drawn in the page's ink.
	draw(s, [[13, 140], [10, 124], [9, 112.5]], 1.2);
	loop(s, ellipse(9, 108, 4.5, 4.5, 12), 1.2);
	draw(s, [[22, 245], [17, 256], [21, 260]], 1.3);
	draw(s, [[24, 246], [28, 256], [24, 260]], 1.3);
	const marks = onAccent(s, () => {
		loop(s, head, 1.7);
		loop(s, torso, 1.6);
		loop(s, treads, 1.5);
		for (const leg of legs) loop(s, leg, 1.3);
		for (const x of [40, 56, 72, 88, 102]) loop(s, ellipse(x, 292, 5, 5, 12), 1);
		for (const leg of legs) for (const y of [272, 278]) draw(s, [[leg[0]![0], y], [leg[1]![0], y]], 0.6);
		for (const ear of ears) loop(s, ear, 1.2);
		for (let y = 188; y < 198; y += 3) draw(s, [[62, y], [78, y + 1.5]], 0.9);
		draw(s, [[62, 198], [78, 198]], 0.9);

		// The slot on top of the head.
		loop(s, roundRect(28, 122, 112, 130, 2), 1.4);

		// Eyes: glass in a rim, pupils when resting, a smug half-lid when talking.
		for (const [x, y] of eyes) {
			loop(s, ellipse(x, y, 12.5, 12.5, 22), 1.6);
			loop(s, ellipse(x, y, 10, 10, 20), 0.9);
			if (talking) {
				draw(s, [[x - 10, y - 2], [x + 10, y - 2]], 1.4);
				shade(s, [...arc(x, y, 10, 10, 190, 350, 10)], -0.9, 1.4);
				dot(s, x - 3, y + 3, 1.8);
			} else {
				dot(s, x + 3, y + 1, 3);
				dot(s, x + 4.4, y - 0.4, 0.8);
			}
		}

		// The mouth grille.
		loop(s, roundRect(52, 167, 88, 181, 3), 1.2);
		for (let x = 58; x < 88; x += 6) draw(s, [[x, 168], [x, 180]], 0.9);
		for (const [x, y] of [[26, 134], [114, 134], [26, 180], [114, 180]] as P[]) dot(s, x, y, 1.1);

		// Chest: a little screen, three knobs and a vent.
		loop(s, roundRect(50, 206, 90, 228, 3), 1.2);
		for (const x of [54, 70, 86]) {
			loop(s, ellipse(x, 242, 5, 5, 12), 1.1);
			draw(s, [[x, 242], [x + 2, 238.5]], 0.8);
		}
		for (const y of [254, 258, 262]) draw(s, [[54, y], [86, y]], 0.8);

		// The arm on the reader's left, a bendy duct ending in a pincer.
		loop(s, arm, 1.2);
		for (const t of [0.3, 0.5, 0.7]) draw(s, [[28 + (26 - 28) * t + 2, 204 + 42 * t], [36 + (18 - 36) * t + 4, 210 + 34 * t]], 0.6);

		shade(s, [[108, 210], [108, 266], [100, 268], [104, 210]], -0.9, 1.5);
		shade(s, [[122, 140], [122, 186], [114, 188], [118, 140]], -0.9, 1.5);
	});
	const v = `${BOT.x} ${BOT.y} ${BOT.width} ${BOT.height}`;
	return finish(s, v, solid, marks, [roundRect(29, 123, 111, 129, 2), roundRect(29, 123, 111, 129, 2)]);
}

// The arm on the reader's right, hanging from its shoulder; the CSS turns it up about the pivot to make a point.
function arm(): string {
	const s = sheet(12301);
	const duct: P[] = [[106, 204], [114, 204], [118, 238], [110, 240]];
	const hand = roundRect(106, 236, 122, 248, 4);
	const finger: P[] = [[112, 246], [116, 246], [116, 256], [112, 256]];
	for (const part of [duct, hand, finger]) dab(s, part, TIN);
	const marks = onAccent(s, () => {
		loop(s, duct, 1.2);
		for (const y of [214, 222, 230]) draw(s, [[107.5, y], [116.5, y + 0.5]], 0.6);
		loop(s, hand, 1.2);
		loop(s, finger, 1.1);
	});
	return finish(s, `${ARM.x} ${ARM.y} ${ARM.width} ${ARM.height}`, [duct, hand, finger], marks);
}

// A question card, 96 x 26: a pink punch card with its corner cut and a row of punched holes along the bottom.
function card(): string {
	const s = sheet(12501);
	const body: P[] = [[10, 1], [95, 1], [95, 25], [1, 25], [1, 10]];
	dab(s, body, CARD);
	const marks = onAccent(s, () => {
		loop(s, body, 1.2);
		for (let x = 12; x < 90; x += 6) s.ink += pathOf(box(x, 19.5, x + 2.4, 23), true);
	});
	return finish(s, '0 0 96 26', [body], marks);
}

// The three looks side by side in one strip, each BOT.width wide.
function strip(): string {
	const looks: Look[] = ['rest', 'shut', 'lit'];
	const cells = looks.map((look, k) =>
		robot(look).replace('<svg xmlns="http://www.w3.org/2000/svg"', `<svg x="${k * BOT.width}" y="0" width="${BOT.width}" height="${BOT.height}"`),
	);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOT.width * 3} ${BOT.height}">${cells.join('')}</svg>`;
}

write('state-graph-room', room());
write('state-graph-robot', strip());
write('state-graph-arm', arm());
write('state-graph-card', card());
