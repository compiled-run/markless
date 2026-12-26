// The luchador take on the payload page: a ring corner with a mask stand, a wrestler flexing, and his three masks.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';

const SKIN = '#e2b48c';
const CANVAS = '#e8e2d4';
const PURPLE = '#b39ad8';

// The ring is 210 x 240, the floor from y 206; the wrestler stands at x 82, the mask stand's pole at x 178.
function ring(): string {
	const s = sheet(9601);
	const shapes: P[][] = [];
	const marks: string[] = [];
	const paint = (shape: P[], colour: string, ink: () => void) => {
		dab(s, shape, colour);
		shapes.push(shape);
		marks.push(onAccent(s, ink));
	};
	const floor: P[] = [[0, 206], [210, 206], [210, 240], [0, 240]];
	paint(floor, CANVAS, () => {
		draw(s, [[0, 206], [210, 206]], 1.6);
		shade(s, box(0, 224, 210, 240), 0.5, 3.2);
	});
	for (const x of [6, 198]) {
		const post = box(x, 70, x + 8, 208);
		paint(post, '#cfcfd4', () => loop(s, post, 1.4));
		const pad = roundRect(x - 2, 112, x + 10, 168, 3);
		paint(pad, RED, () => loop(s, pad, 1.3));
	}
	for (const [y, colour] of [[96, RED], [126, '#fbf6ea'], [156, BLUE]] as const) {
		const rope = box(14, y, 198, y + 5);
		paint(rope, colour, () => {
			draw(s, [[14, y], [198, y]], 1.2);
			draw(s, [[14, y + 5], [198, y + 5]], 1.2);
		});
	}
	// The mask stand: a pole on a foot, with three pegs.
	const pole = box(176, 40, 181, 204);
	const foot = roundRect(160, 200, 197, 207, 3);
	paint(pole, '#b8925a', () => loop(s, pole, 1.2));
	paint(foot, '#b8925a', () => loop(s, foot, 1.3));
	for (const y of [62, 112, 162]) draw(s, [[176, y], [168, y - 4]], 1.4);
	return finish(s, '0 0 210 240', shapes, marks.join(''));
}

// The wrestler flexing, 210 x 240 like the ring: head centred at (82, 58), boots on the floor.
function wrestler(): string {
	const s = sheet(9631);
	const shapes: P[][] = [];
	const marks: string[] = [];
	const paint = (shape: P[], colour: string, ink: () => void) => {
		dab(s, shape, colour);
		shapes.push(shape);
		marks.push(onAccent(s, ink));
	};
	const legs: P[][] = [
		[[62, 150], [80, 150], [78, 196], [62, 196]],
		[[84, 150], [102, 150], [102, 196], [86, 196]],
	];
	for (const leg of legs) paint(leg, SKIN, () => loop(s, leg, 1.4));
	const boots: P[][] = [roundRect(56, 190, 80, 208, 4), roundRect(84, 190, 108, 208, 4)];
	for (const boot of boots) paint(boot, PURPLE, () => {
		loop(s, boot, 1.4);
		draw(s, [[boot[0]![0] + 4, 196], [boot[0]![0] + 18, 196]], 0.7);
	});
	const arms: P[][] = [
		[[52, 86], [24, 84], [18, 56], [30, 54], [34, 74], [54, 76]],
		[[112, 86], [140, 84], [146, 56], [134, 54], [130, 74], [110, 76]],
	];
	for (const arm of arms) paint(arm, SKIN, () => {
		loop(s, arm, 1.5);
		draw(s, arc(arm[2]![0] < 82 ? 30 : 134, 72, 7, 5, 200, 330, 6), 0.8);
	});
	for (const [x, y] of [[24, 50], [140, 50]] as P[]) paint(ellipse(x, y, 8, 7, 14), SKIN, () => loop(s, ellipse(x, y, 8, 7, 14), 1.3));
	const torso: P[] = [[50, 76], [114, 76], [106, 126], [58, 126]];
	paint(torso, SKIN, () => {
		loop(s, torso, 1.6);
		draw(s, arc(70, 92, 10, 5, 20, 160, 8), 0.9);
		draw(s, arc(94, 92, 10, 5, 20, 160, 8), 0.9);
		draw(s, [[82, 98], [82, 120]], 0.7);
		shade(s, [[100, 80], [112, 78], [106, 124], [98, 124]], -0.9, 2.4);
	});
	const trunks: P[] = [[58, 124], [106, 124], [104, 154], [60, 154]];
	paint(trunks, PURPLE, () => {
		loop(s, trunks, 1.5);
		draw(s, [[82, 140], [82, 154]], 0.9);
	});
	const belt = box(56, 120, 108, 132);
	const plate = ellipse(82, 126, 11, 9, 20);
	paint(belt, '#3b302a', () => loop(s, belt, 1.3));
	paint(plate, YELLOW, () => {
		loop(s, plate, 1.3);
		loop(s, ellipse(82, 126, 5, 4, 12), 0.8);
	});
	const neck = box(74, 72, 90, 80);
	paint(neck, SKIN, () => loop(s, neck, 1.2));
	const head = ellipse(82, 56, 19, 22, 30);
	paint(head, SKIN, () => loop(s, head, 1.5));
	return finish(s, '0 0 210 240', shapes, marks.join(''));
}

// Three masks side by side, each 50 x 56 with the head's middle at (25, 28): lightning, moon and bull.
function masks(): string {
	const s = sheet(9661);
	const shapes: P[][] = [];
	let marks = '';
	const kinds = [
		{ colour: YELLOW, trim: RED },
		{ colour: BLUE, trim: '#fbf6ea' },
		{ colour: RED, trim: '#fbf6ea' },
	];
	kinds.forEach(({ colour, trim }, i) => {
		const x = 25 + i * 50;
		const face = ellipse(x, 30, 20, 24, 30);
		dab(s, face, colour);
		shapes.push(face);
		const eyes = [ellipse(x - 8, 26, 6, 4.5, 14), ellipse(x + 8, 26, 6, 4.5, 14)];
		const mouth = ellipse(x, 42, 6, 3.5, 12);
		for (const hole of [...eyes, mouth]) {
			dab(s, hole, trim);
			shapes.push(hole);
		}
		const bolt: P[] = [[x - 2, 8], [x + 5, 8], [x + 1, 16], [x + 6, 16], [x - 4, 30], [x - 1, 19], [x - 6, 19]];
		const moon: P[] = [...arc(x, 15, 7, 7, 120, 420, 12), ...arc(x + 3, 13, 6, 6, 400, 140, 10)];
		if (i === 0) dab(s, bolt, RED);
		if (i === 1) dab(s, moon, '#fbf6ea');
		if (i === 2) for (const side of [-1, 1]) dab(s, [[x + side * 13, 14], [x + side * 22, 2], [x + side * 17, 17]], '#fbf6ea');
		marks += onAccent(s, () => {
			loop(s, face, 1.5);
			for (const hole of [...eyes, mouth]) loop(s, hole, 1.1);
			for (const side of [-1, 1]) dot(s, x + side * 8, 26.5, 1.4);
			if (i === 0) loop(s, bolt, 1);
			if (i === 1) loop(s, moon, 1);
			if (i === 2) for (const side of [-1, 1]) loop(s, [[x + side * 13, 14], [x + side * 22, 2], [x + side * 17, 17]], 1.1);
			draw(s, [[x - 18, 48], [x - 10, 52]], 0.7);
			draw(s, [[x + 18, 48], [x + 10, 52]], 0.7);
		});
	});
	return finish(s, '0 0 150 56', shapes, marks);
}

write('paym-ring', ring());
write('paym-wrestler', wrestler());
write('paym-masks', masks());
