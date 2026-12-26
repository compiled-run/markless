// The gear stick for the Conditionals "@switch" variants: a car on a street, what each gear does to it, and the stick's knob and gate.
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// Drawn in 240 x 170 units, the kerb at y 146 and the road below it; the car faces right with its rear at x 66 and its nose at x 174. Every layer shows the middle of that, 1.2 times larger.
const VIEW = '20 28 200 141.7';
const KERB = 146;
const REAR = 66;
const NOSE = 174;
const GLASS = '#cfe3f1';
const SMOKE = '#d9d3c7';

function street(): string {
	const s = sheet(9701);
	draw(s, [[0, KERB], [240, KERB + 0.5]], 1.6);
	draw(s, [[0, 168], [240, 168]], 1);
	for (let x = 8; x < 240; x += 34) draw(s, [[x, 158], [x + 16, 158.3]], 1.6);
	shade(s, box(0, KERB + 1.5, 240, 152), 0.6, 3.6);

	// A street lamp on the left.
	draw(s, [[34, KERB], [34, 66], [38, 58], [48, 56]], 1.6);
	draw(s, [[37, KERB], [37, 68]], 1.1);
	const bulb: P[] = [[44, 56], [54, 56], [52, 62], [46, 62]];
	dab(s, bulb, YELLOW);
	let marks = onAccent(s, () => loop(s, bulb, 1.2));
	loop(s, [[30, KERB], [41, KERB], [40, KERB - 6], [31, KERB - 6]], 1.2);

	// A tree on the right.
	const crown: P[] = [...arc(202, 72, 20, 19, 0, 360, 22)];
	dab(s, crown, GREEN);
	marks += onAccent(s, () => {
		loop(s, crown, 1.5);
		shade(s, arc(202, 72, 17, 16, 10, 100, 8).concat([[202, 72]]), -0.9, 2.6);
	});
	draw(s, [[198, KERB], [199, 90]], 1.6);
	draw(s, [[206, KERB], [205, 90]], 1.6);

	const sun = ellipse(160, 46, 9, 9, 18);
	dab(s, sun, YELLOW);
	marks += onAccent(s, () => loop(s, sun, 1.3));
	draw(s, [...arc(92, 50, 9, 7, 180, 360, 8), ...arc(106, 46, 10, 9, 200, 360, 8), ...arc(120, 51, 8, 6, 220, 360, 8), [128, 53], [84, 53]], 1.1);

	marks += car(s);
	return finish(s, VIEW, [], marks);
}

/** The car, side-on facing right, on the kerb line; returns its marks on pastel. */
function car(s: Sheet): string {
	const body: P[] = [[REAR, 132], [REAR + 2, 118], [REAR + 20, 114], [REAR + 34, 94], [REAR + 72, 94], [REAR + 88, 114], [NOSE - 4, 118], [NOSE, 130], [NOSE - 2, 136], [REAR + 2, 136]];
	const back = [[REAR + 37, 98], [REAR + 52, 98], [REAR + 52, 113], [REAR + 26, 113]] as P[];
	const front = [[REAR + 56, 98], [REAR + 70, 98], [REAR + 82, 113], [REAR + 56, 113]] as P[];
	const lamp: P[] = [[NOSE - 6, 120], [NOSE - 1, 121], [NOSE, 126], [NOSE - 5, 125]];
	const tail: P[] = [[REAR + 1, 120], [REAR + 5, 120], [REAR + 5, 126], [REAR + 1, 126]];
	dab(s, body, RED);
	dab(s, back, GLASS);
	dab(s, front, GLASS);
	dab(s, lamp, YELLOW);
	const wheels = [REAR + 22, NOSE - 22].map((x) => ellipse(x, 137, 10, 10, 22));
	const marks = onAccent(s, () => {
		loop(s, body, 1.8);
		loop(s, back, 1.1);
		loop(s, front, 1.1);
		loop(s, lamp, 1);
		loop(s, tail, 1);
		draw(s, [[REAR + 54, 114], [REAR + 54, 134]], 1);
		draw(s, [[REAR + 60, 120], [REAR + 66, 120]], 1.2);
		shade(s, [[REAR + 4, 128], [NOSE - 4, 128], [NOSE - 4, 135], [REAR + 4, 135]], -0.9, 2.2);
	});
	for (const wheel of wheels) {
		const [cx] = wheel[0] ?? [0, 0];
		loop(s, wheel, 1.8);
		loop(s, ellipse(cx - 10, 137, 4, 4, 12), 1.2);
	}
	return marks;
}

// Park: engine off, and a cat has curled up asleep on the warm roof.
function park(): string {
	const s = sheet(9801);
	const cat: P[] = [...arc(REAR + 52, 92, 17, 9, 180, 360, 16), [REAR + 70, 93], [REAR + 34, 93]];
	const ears: P[][] = [[[REAR + 63, 86], [REAR + 66, 78], [REAR + 69, 86]], [[REAR + 68, 86], [REAR + 72, 79], [REAR + 73, 88]]];
	dab(s, cat, PINK);
	for (const ear of ears) dab(s, ear, PINK);
	const marks = onAccent(s, () => {
		loop(s, cat, 1.4);
		for (const ear of ears) loop(s, ear, 1.1);
		draw(s, arc(REAR + 64, 89, 2.4, 1.4, 20, 160, 5), 0.9);
		draw(s, arc(REAR + 70, 89, 2.4, 1.4, 20, 160, 5), 0.9);
		draw(s, [[REAR + 36, 92], [REAR + 26, 90], [REAR + 22, 96], [REAR + 28, 100]], 1.4);
	});
	for (const [x, y, k] of [[REAR + 80, 70, 4], [REAR + 88, 60, 5], [REAR + 98, 48, 6]] as const) draw(s, [[x - k, y - k], [x + k, y - k], [x - k, y + k], [x + k, y + k]], 1.1);
	return finish(s, VIEW, [], marks);
}

// Reverse: white lamps on at the back, a beep, and lines trailing ahead of the nose.
function reverse(): string {
	const s = sheet(9901);
	for (const [dx, dy] of [[-16, -8], [-20, 0], [-16, 8]]) draw(s, [[REAR - 3, 123], [REAR - 3 + dx, 123 + dy]], 1.3);
	for (const r of [8, 14]) draw(s, arc(REAR + 4, 108, r, r, 200, 290, 6), 1.3);
	for (const y of [104, 118, 130]) draw(s, [[NOSE + 8, y], [NOSE + 30, y]], 1.4);
	for (const x of [REAR + 22, NOSE - 22]) draw(s, arc(x, 137, 14, 14, 200, 250, 6), 1.1);
	return finish(s, VIEW, []);
}

// Drive: off it goes, speed lines behind and dust kicked up under the back wheel.
function drive(): string {
	const s = sheet(9951);
	for (const [y, len] of [[100, 36], [112, 48], [124, 40], [134, 30]] as const) draw(s, [[REAR - 6, y], [REAR - 6 - len, y]], 1.5);
	const dust = [ellipse(REAR + 2, 142, 8, 5, 14), ellipse(REAR - 12, 139, 6, 4, 12), ellipse(REAR - 24, 141, 4, 3, 10)];
	for (const puff of dust) dab(s, puff, SMOKE);
	const marks = onAccent(s, () => dust.forEach((puff) => loop(s, puff, 1)));
	for (const x of [REAR + 22, NOSE - 22]) draw(s, arc(x, 137, 14, 14, 110, 160, 6), 1.1);
	return finish(s, VIEW, [], marks);
}

// Neutral, or any gear with no case: the engine roars, smoke pours out, and the car doesn't move.
function idle(): string {
	const s = sheet(9981);
	const puffs = [ellipse(REAR - 8, 128, 9, 7, 16), ellipse(REAR - 22, 116, 12, 10, 18), ellipse(REAR - 34, 98, 14, 12, 20)];
	for (const puff of puffs) dab(s, puff, SMOKE);
	const marks = onAccent(s, () => puffs.forEach((puff) => loop(s, puff, 1.2)));
	for (const [x, y, side] of [[REAR + 30, 88, -1], [REAR + 76, 88, 1], [NOSE + 6, 112, 1]] as const)
		for (const k of [0, 5]) draw(s, [[x + side * k, y - k], [x + side * (k + 4), y - k - 5]], 1.2);
	return finish(s, VIEW, [], marks);
}

/** One gear's stretch of the gate, 60 x 56: the plate, the slot and its notch, and with `knob` the stick standing in it. */
function notch(seed: number, knob: boolean): string {
	const s = sheet(seed);
	const plate: P[] = [[0, 40], [60, 40], [60, 55], [0, 55]];
	draw(s, [[0, 40], [60, 40.3]], 1.5);
	draw(s, [[0, 55], [60, 55.3]], 1.5);
	draw(s, [[0, 47.5], [60, 47.7]], 3);
	loop(s, ellipse(30, 47.5, 4, 4, 12), 1.4);
	if (!knob) return finish(s, '0 0 60 56', [plate]);
	const ball = ellipse(30, 13, 12, 11.5, 22);
	const boot: P[] = [[21, 38], [39, 38], [42, 48], [18, 48]];
	dab(s, ball, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, ball, 1.7);
		draw(s, arc(30, 13, 7, 6, 200, 280, 6), 1);
	});
	loop(s, [[27, 24], [33, 24], [33, 38], [27, 38]], 1.5);
	loop(s, boot, 1.5);
	shade(s, [[22, 39], [38, 39], [41, 47], [19, 47]], -0.9, 1.8);
	return finish(s, '0 0 60 56', [plate, ball, [[27, 24], [33, 24], [33, 38], [27, 38]], boot], marks);
}

write('sw-gear-street', street());
write('sw-gear-park', park());
write('sw-gear-reverse', reverse());
write('sw-gear-drive', drive());
write('sw-gear-idle', idle());
write('sw-gear-slot', notch(9991, false));
write('sw-gear-stick', notch(9993, true));
