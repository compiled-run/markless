// The pull-back race car for The state graph "a calculated value runs again only when what it reads changes": a toy track running away to the wall with a speed sign at its end, the car seen from behind, its flames sticker, and the sticker sheet full and peeled.
// Run from website/: node --experimental-strip-types scripts/example-art/graph2-chain-car.ts
import { dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

const BLUE = '#7fb0d8';
const RED = '#e07a6a';
const ORANGE = '#f0a050';
const YELLOW = '#f2cf5b';
const PLATE = '#f4f1ea';

// The scene is 160 x 258, seen from behind the car: the floor runs away to the wall at y 117 and
// meets the eye at (80, 70); a point on the floor 170 below the eye at depth z is drawn at
// y = 70 + 170 * 160 / (160 + z).
const EYE: P = [80, 70];
const WALL = 117;
const depthY = (z: number) => EYE[1] + (170 * 160) / (160 + z);
// A point on the floor x units from the middle at the near edge (y 240), carried to depth y.
const toward = (x: number, y: number): P => [EYE[0] + x * ((y - EYE[1]) / 170), y];

function scene(): string {
	const s = sheet(9101);
	// The wall's skirting board and the floorboards running away to it.
	draw(s, [[0, WALL], [160, WALL]], 1.8);
	draw(s, [[0, WALL - 7], [160, WALL - 7]], 1);
	for (const x of [-210, -150, -95, 95, 150, 210]) draw(s, [toward(x, 258), toward(x, WALL + 1)], 0.9);
	for (const [x, z] of [[-180, 30], [-120, 140], [120, 60], [180, 220]] as P[]) {
		const y = depthY(z);
		draw(s, [toward(x - 30, y), toward(x + 26, y)], 0.8);
	}
	// The track: an orange strip with a rail on each side and a dashed middle line.
	const track: P[] = [toward(-56, 258), toward(56, 258), toward(56, WALL + 1), toward(-56, WALL + 1)];
	const marks = onAccent(s, () => {
		dab(s, track, ORANGE);
		draw(s, [toward(-56, 258), toward(-56, WALL + 1)], 1.6);
		draw(s, [toward(56, 258), toward(56, WALL + 1)], 1.6);
		draw(s, [toward(-49, 258), toward(-49, WALL + 1)], 0.9);
		draw(s, [toward(49, 258), toward(49, WALL + 1)], 0.9);
		for (let z = -16; z < 400; z += 44) {
			const [a, b] = [depthY(z), depthY(z + 20)];
			if (a > 258) continue;
			draw(s, [toward(0, a), toward(0, b)], 1.2);
		}
		loop(s, [toward(-58, WALL + 3), toward(58, WALL + 3), toward(58, WALL - 1), toward(-58, WALL - 1)], 1.2);
	});
	// The speed sign stands at the end of the track: a white plate on a post, its number window dark.
	const plate = roundRect(84, 6, 156, 66, 3.5);
	const window = roundRect(90, 28, 150, 61, 2);
	const signMarks = onAccent(s, () => {
		dab(s, plate, PLATE);
		loop(s, plate, 1.9);
		loop(s, roundRect(87, 9, 153, 63.5, 2.5), 0.8);
		dab(s, window, '#24211d');
		loop(s, window, 1.5);
	});
	draw(s, [[117, 67], [117, WALL + 6]], 1.6);
	draw(s, [[123, 67], [123, WALL + 6]], 1.6);
	shade(s, [[118, 68], [122, 68], [122, WALL + 5], [118, WALL + 5]], -0.9, 2);
	loop(s, [[111, WALL + 8], [113, WALL + 4], [127, WALL + 4], [129, WALL + 8]], 1.3);
	return finish(s, '0 0 160 258', [], marks + signMarks);
}

// The car from behind is 80 x 46: fat tyres, the body with its back panel, the driver's helmet and the wing.
const BODY: P[] = [[17, 44], [17, 30], [24, 22], [56, 22], [63, 30], [63, 44]];

function car(): string {
	const s = sheet(9201);
	const marks = onAccent(s, () => {
		for (const x of [2, 62]) {
			dab(s, roundRect(x, 22, x + 16, 45, 3), '#6d675d');
			loop(s, roundRect(x, 22, x + 16, 45, 3), 1.6);
			for (let y = 26; y < 43; y += 4) draw(s, [[x + 3, y], [x + 13, y]], 0.8);
		}
		dab(s, BODY, BLUE);
		dab(s, ellipse(40, 16, 6.5, 6.2, 20), PLATE);
		dab(s, roundRect(36, 39, 44, 42.5, 1), RED);
		loop(s, BODY, 1.7);
		loop(s, roundRect(22, 29, 58, 43, 1.5), 0.8);
		loop(s, roundRect(36, 39, 44, 42.5, 1), 0.9);
		// The driver's helmet with a stripe.
		loop(s, ellipse(40, 16, 6.5, 6.2, 20), 1.3);
		draw(s, [[40, 9.8], [40, 22]], 1);
		// The wing on two struts, with endplates and the number seven.
		draw(s, [[29, 22], [29, 8]], 1.3);
		draw(s, [[51, 22], [51, 8]], 1.3);
		dab(s, roundRect(6, 1.5, 74, 8, 1), RED);
		loop(s, roundRect(6, 1.5, 74, 8, 1), 1.4);
		loop(s, roundRect(4, 0, 8, 12, 1), 1.1);
		loop(s, roundRect(72, 0, 76, 12, 1), 1.1);
		dab(s, ellipse(40, 4.8, 3.6, 3, 14), PLATE);
		draw(s, [[38.4, 3.3], [41.8, 3.3], [39.6, 7]], 0.9);
		shade(s, [[17, 40], [63, 40], [63, 44], [17, 44]], -0.9, 1.5);
	});
	return finish(s, '0 0 80 46', [], marks);
}

// The flames lick up the back panel from its bottom edge.
const FLAME: P[] = [[23, 43], [22.5, 37], [25, 30], [26, 34], [28.5, 37], [30, 30], [33, 24.5], [33.5, 30], [36, 34], [38.5, 27], [41.5, 21.5], [42, 27], [44, 33], [47, 28], [50, 25], [49.5, 31], [51, 35], [54, 32], [57, 30], [57.5, 37], [57, 43]];
const place = (points: P[], k: number, ox: number, oy: number): P[] => points.map(([x, y]) => [ox + (x - 22.5) * k, oy + (y - 21.5) * k]);
const inner = (points: P[]): P[] => points.map(([x, y]) => [40 + (x - 40) * 0.62, 43 + (y - 43) * 0.62]);

function flames(s: Sheet, k: number, ox: number, oy: number) {
	dab(s, place(FLAME, k, ox, oy), ORANGE);
	dab(s, place(inner(FLAME), k, ox, oy), YELLOW);
	loop(s, place(FLAME, k, ox, oy), 1.1 * Math.sqrt(k));
	loop(s, place(inner(FLAME), k, ox, oy), 0.7 * Math.sqrt(k));
}

function decal(): string {
	const s = sheet(9401);
	const marks = onAccent(s, () => flames(s, 1, 22.5, 21.5));
	return finish(s, '0 0 80 46', [], marks);
}

// The sticker sheet is 88 x 60, taped to the wall: a backing card with the flames, or the cut where they were.
function stickerSheet(full: boolean): string {
	const s = sheet(full ? 9501 : 9601);
	const card = roundRect(4, 5, 84, 57, 3);
	const marks = onAccent(s, () => {
		dab(s, card, PLATE);
		loop(s, card, 1.7);
		for (const x of [8, 66]) {
			dab(s, [[x, 1], [x + 14, 2], [x + 14, 9], [x, 8]], YELLOW);
			loop(s, [[x, 1], [x + 14, 2], [x + 14, 9], [x, 8]], 0.7);
		}
		if (full) flames(s, 1.75, 13.5, 12);
		else loop(s, place(FLAME, 1.75, 13.5, 12), 0.6);
	});
	return finish(s, '0 0 88 60', [], marks);
}

write('graph2-car-scene', scene());
write('graph2-car-body', car());
write('graph2-car-flames', decal());
write('graph2-car-sheet', stickerSheet(true));
write('graph2-car-peeled', stickerSheet(false));
