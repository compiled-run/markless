// The town clock, for the Shared "reach a value from anywhere" take: a square at dusk, the clock tower and its iron crank, the bakery, the station and Mrs Adeyemi at the bus stop with her watch.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const CREAM = '#fbf6ea';
const TAN = '#e6c48f';
const ORANGE = '#f4a259';
const SKIN = '#b07a52';

// A clock face: rim, ticks every hour, heavier at the quarters. Returns its dark marks.
function face(s: Sheet, cx: number, cy: number, r: number, bars = false): string {
	dab(s, ellipse(cx, cy, r, r, 30), CREAM);
	return onAccent(s, () => {
		loop(s, ellipse(cx, cy, r, r, 36), 1.5);
		loop(s, ellipse(cx, cy, r + 2.2, r + 2.2, 36), 1.1);
		for (let h = 0; h < 12; h++) {
			const a = (h * Math.PI) / 6;
			const long = bars || h % 3 === 0;
			const [inner, outer] = [r * (long ? 0.72 : 0.82), r * 0.92];
			draw(s, [[cx + Math.sin(a) * inner, cy - Math.cos(a) * inner], [cx + Math.sin(a) * outer, cy - Math.cos(a) * outer]], long ? 1.4 : 0.8);
		}
	});
}

// The ground under a building: the kerb line and a few cobbles.
function ground(s: Sheet, w: number, y: number) {
	draw(s, [[-4, y], [w + 4, y + 0.4]], 1.6);
	// A plain band under the pen line, so the kerb runs on unbroken into the next building.
	s.ink += pathOf(box(-1, y - 0.6, w + 1, y + 0.6), true);
	for (let x = 4; x < w - 6; x += 13) draw(s, arc(x + 5, y + 6, 5, 2.4, 200, 340, 6), 0.7);
}

// Stars over a building, in its own units, so the street's sky runs on from one building to the next.
function stars(s: Sheet, points: P[]) {
	for (const [x, y] of points) {
		draw(s, [[x - 2.5, y], [x + 2.5, y]], 0.8);
		draw(s, [[x, y - 2.5], [x, y + 2.5]], 0.8);
	}
}

// Every building is 224 tall with the pavement at 216 from its top. 90 x 224: the tower, its face at (45, 76) r 19 and the crank's hub at (45, 160).
function tower(): string {
	const s = sheet(7201);
	const body: P[] = [[22, 46], [68, 46], [68, 212], [22, 212]];
	const roof: P[] = [[14, 46], [45, 8], [76, 46]];
	ground(s, 90, 212);
	loop(s, body, 1.8);
	loop(s, roof, 1.7);
	shade(s, [[45, 12], [74, 45], [52, 45]], -0.9, 2.2);
	draw(s, [[18, 52], [72, 52]], 1.2);
	draw(s, [[45, 8], [45, -2]], 1);
	draw(s, [[39, 0], [51, 0], [48, -3]], 0.9);
	for (let y = 104; y < 205; y += 9) {
		const off = (y / 9) % 2 ? 0 : 7;
		draw(s, [[24, y], [32, y]], 0.5);
		draw(s, [[56 + off * 0.5, y + 4], [66, y + 4]], 0.5);
	}
	shade(s, [[58, 54], [67, 54], [67, 211], [58, 211]], -0.9, 3);
	const window = [...arc(45, 104, 6, 6, 180, 360, 8), [51, 124], [39, 124]] as P[];
	loop(s, window, 1.2);
	shade(s, window, 0.9, 2);
	const door = [...arc(45, 190, 9, 9, 180, 360, 10), [54, 212], [36, 212]] as P[];
	loop(s, door, 1.4);
	draw(s, [[45, 181], [45, 212]], 0.8);
	dot(s, 49, 200, 1);
	// The iron plate the crank turns on, and the way it turns.
	loop(s, ellipse(45, 160, 7, 7, 18), 1.4);
	draw(s, arc(45, 160, 23, 23, 205, 290, 10), 0.9);
	draw(s, [[49.5, 133.5], [53, 137.6], [48.6, 139.6]], 0.9);
	stars(s, [[8, 20], [82, 60]]);
	for (const a of [0, 90, 180, 270]) dot(s, 45 + Math.cos((a * Math.PI) / 180) * 4.8, 160 + Math.sin((a * Math.PI) / 180) * 4.8, 0.9);
	const marks = face(s, 45, 76, 19);
	return finish(s, '0 -4 90 224', [body, roof], marks);
}

// 100 x 100, the hub in the middle: an iron arm and a wooden handle at its end.
function crank(): string {
	const s = sheet(7301);
	const arm: P[] = [[44, 50], [46.5, 18], [53.5, 18], [56, 50]];
	const grip = roundRect(42, 4, 58, 22, 6);
	dab(s, grip, PINK);
	const marks = onAccent(s, () => {
		loop(s, grip, 1.4);
		draw(s, [[45, 10], [55, 10]], 0.7);
	});
	loop(s, arm, 1.6);
	shade(s, [[51, 22], [53.5, 22], [55.5, 48], [51, 48]], -0.9, 1.6);
	loop(s, ellipse(50, 50, 9, 9, 20), 1.7);
	loop(s, ellipse(50, 50, 3, 3, 10), 1.1);
	return finish(s, '0 0 100 100', [arm, ellipse(50, 50, 9, 9, 20)], marks);
}

function hand(minute: boolean): string {
	const s = sheet(minute ? 7401 : 7411);
	const tip = minute ? 9 : 24;
	const w = minute ? 2.6 : 4;
	const blade: P[] = [[50 - w, 56], [50 - w * 0.6, tip + 8], [50, tip], [50 + w * 0.6, tip + 8], [50 + w, 56]];
	const marks = onAccent(s, () => {
		loop(s, blade, 1.4);
		shade(s, blade, 0.2, 1.1);
		dot(s, 50, 50, 3.2);
	});
	return finish(s, '0 0 100 100', [], marks);
}

// 110 x 150: the shopfront, the clock at (30, 24) r 14, the window under its striped awning.
function bakery(): string {
	const s = sheet(7501);
	const wall: P[] = [[4, 8], [106, 8], [106, 142], [4, 142]];
	ground(s, 110, 142);
	loop(s, wall, 1.8);
	draw(s, [[2, 8], [108, 8]], 1.6);
	draw(s, [[4, 13], [106, 13]], 0.9);
	shade(s, [[96, 14], [105, 14], [105, 141], [96, 141]], -0.9, 3);
	// The awning: stripes, every other one pink, and a scalloped edge.
	const marks: string[] = [];
	for (let i = 0; i < 8; i++) {
		const x0 = 6 + i * 12.25;
		const stripe: P[] = [[x0, 44], [x0 + 12.25, 44], [x0 + 12.25, 58], ...arc(x0 + 6.1, 58, 6.1, 4, 0, 180, 6)];
		if (i % 2 === 0) dab(s, stripe, PINK);
	}
	marks.push(
		onAccent(s, () => {
			draw(s, [[4, 44], [106, 44]], 1.5);
			for (let i = 0; i < 8; i++) {
				const x0 = 6 + i * 12.25;
				draw(s, arc(x0 + 6.1, 58, 6.1, 4, 0, 180, 6), 1.2);
				draw(s, [[x0, 44], [x0, 58]], 0.8);
			}
		}),
	);
	// The window and the bread on its shelf.
	loop(s, box(10, 68, 62, 130), 1.6);
	draw(s, [[10, 116], [62, 116]], 1.1);
	const loaves = [ellipse(20, 111, 7, 4.5, 14), ellipse(36, 111, 7.5, 5, 14), roundRect(46, 106, 60, 115, 4)];
	for (const loaf of loaves) dab(s, loaf, TAN);
	const pretzel = ellipse(82, 30, 9, 7, 16);
	dab(s, pretzel, TAN);
	marks.push(
		onAccent(s, () => {
			for (const loaf of loaves) loop(s, loaf, 1.2);
			for (const x of [16, 20, 24]) draw(s, [[x, 109], [x + 2, 112]], 0.7);
			draw(s, [[30, 110], [42, 110]], 0.7);
			for (const x of [50, 54, 58]) draw(s, [[x, 108], [x - 2, 113]], 0.7);
			// The baker's pretzel on its bracket.
			loop(s, pretzel, 1.3);
			draw(s, [[75, 34], [82, 26], [89, 34]], 1.1);
		}),
	);
	draw(s, [[82, 14], [82, 23]], 1);
	draw(s, [[74, 14], [96, 14]], 1.2);
	shade(s, box(10, 68, 62, 100), 0.9, 4);
	// The door.
	loop(s, box(70, 66, 98, 142), 1.6);
	loop(s, box(75, 72, 93, 100), 1.1);
	dot(s, 93, 108, 1.2);
	marks.push(face(s, 30, 26, 13));
	stars(s, [[14, -60], [58, -30], [96, -66], [80, -14]]);
	return finish(s, '0 -74 110 224', [wall], marks.join(''));
}

// 130 x 170: the station, its round clock at (65, 32) r 14 and the departure board.
function station(): string {
	const s = sheet(7601);
	const wall: P[] = [[8, 48], [122, 48], [122, 162], [8, 162]];
	const pediment: P[] = [[2, 48], [65, 6], [128, 48]];
	ground(s, 130, 162);
	loop(s, wall, 1.8);
	loop(s, pediment, 1.7);
	draw(s, [[4, 54], [126, 54]], 1.1);
	shade(s, [[112, 55], [121, 55], [121, 161], [112, 161]], -0.9, 3);
	loop(s, box(20, 60, 110, 84), 1.5);
	const arch = [...arc(65, 116, 24, 22, 180, 360, 14), [89, 162], [41, 162]] as P[];
	loop(s, arch, 1.6);
	shade(s, arch, 0.9, 3.2);
	for (const x of [24, 106]) {
		const pane = [...arc(x, 108, 8, 8, 180, 360, 8), [x + 8, 140], [x - 8, 140]] as P[];
		loop(s, pane, 1.2);
		draw(s, [[x, 100], [x, 140]], 0.7);
	}
	// A lamp on each side of the arch.
	const lamps = [ellipse(36, 98, 3.4, 4.2, 12), ellipse(94, 98, 3.4, 4.2, 12)];
	for (const lamp of lamps) dab(s, lamp, YELLOW);
	for (const x of [36, 94]) draw(s, [[x, 93], [x, 89]], 0.9);
	const marks = [onAccent(s, () => lamps.forEach((lamp) => loop(s, lamp, 1))), face(s, 65, 32, 13, true)];
	stars(s, [[16, -40], [60, -26], [110, -46], [122, 6]]);
	return finish(s, '0 -54 130 224', [wall, pediment, box(20, 60, 110, 84)], marks.join(''));
}

// 110 x 150: the bus sign, a bench, Mrs Adeyemi checking her watch, and the callout that shows it large at (80, 26) r 12.
function busStop(): string {
	const s = sheet(7701);
	ground(s, 110, 142);
	// The bench behind her and the stop's pole with its sign.
	loop(s, box(66, 110, 106, 115), 1.3);
	loop(s, box(68, 98, 104, 103), 1.1);
	for (const x of [70, 102]) draw(s, [[x, 115], [x, 142]], 1.2);
	draw(s, [[8, 24], [8, 142]], 1.6);
	const disc = ellipse(8, 20, 8, 8, 20);
	dab(s, disc, YELLOW);
	const marks: string[] = [
		onAccent(s, () => {
			loop(s, disc, 1.2);
			loop(s, roundRect(3.5, 15.5, 12.5, 24, 1.5), 0.8);
			draw(s, [[4, 19], [12, 19]], 0.6);
		}),
	];
	// Mrs Adeyemi: her coat, bag and legs, the arm raised to her watch, then her head, glasses and headwrap.
	const coat: P[] = [[40, 70], [60, 70], [68, 124], [32, 124]];
	const sleeve: P[] = [[64, 72], [72, 98], [67, 100], [59, 80]];
	const upper: P[] = [[40, 71], [31, 94], [37, 97], [44, 80]];
	const fore: P[] = [[31, 94], [50, 82], [53, 87], [37, 97]];
	const bag = roundRect(64, 104, 80, 118, 2);
	const head = ellipse(50, 56, 10, 11.5, 24);
	const wrap: P[] = [[61, 53], [67, 49], [68, 43], [62, 40], [58, 33], [48, 27], [36, 20], [26, 22], [28, 32], [34, 40], [32, 46], [39, 53]];
	dab(s, coat, BLUE);
	dab(s, sleeve, BLUE);
	dab(s, upper, BLUE);
	dab(s, fore, BLUE);
	dab(s, bag, PINK);
	dab(s, wrap, ORANGE);
	for (const part of [head, box(42, 124, 47, 139), box(53, 124, 58, 139), ellipse(55, 84, 3, 3, 10), ellipse(70, 101, 3, 2.6, 10)]) dab(s, part, SKIN);
	marks.push(
		onAccent(s, () => {
			loop(s, coat, 1.5);
			draw(s, [[50, 74], [50, 124]], 0.8);
			for (const y of [84, 96, 108]) dot(s, 53, y, 0.9);
			loop(s, sleeve, 1.3);
			loop(s, upper, 1.3);
			loop(s, fore, 1.3);
			loop(s, ellipse(55, 84, 3, 3, 10), 1);
			draw(s, [[70, 101], [72, 108]], 1);
			loop(s, bag, 1.2);
			draw(s, arc(72, 104, 5, 4, 180, 360, 8), 0.9);
			for (const x of [42, 47, 53, 58]) draw(s, [[x, 124], [x, 139]], 1.1);
			draw(s, [[39, 140], [47, 140]], 1.8);
			draw(s, [[53, 140], [61, 140]], 1.8);
			loop(s, head, 1.4);
			loop(s, wrap, 1.4);
			for (const [x, y] of [[56, 35], [48, 29], [40, 24], [32, 22], [28, 30]] as P[]) draw(s, [[46, 46], [x, y]], 0.7);
			draw(s, [[35, 47], [50, 44], [66, 46]], 0.9);
			draw(s, [[38, 50], [50, 48], [62, 50]], 0.7);
			// Reading glasses, her eyes down at her wrist.
			loop(s, ellipse(45.5, 58, 3.4, 2.8, 12), 0.8);
			loop(s, ellipse(54.5, 58, 3.4, 2.8, 12), 0.8);
			draw(s, [[48.9, 57.6], [51.1, 57.6]], 0.7);
			dot(s, 44.8, 59.4, 0.8);
			dot(s, 53.8, 59.4, 0.8);
			draw(s, [[47, 64.5], [50, 65.2], [53, 64.5]], 0.9);
			draw(s, [[46, 67], [50, 67.5]], 0.6);
			// The watch on her wrist.
			loop(s, ellipse(50.5, 84.2, 2.6, 2.6, 10), 1);
		}),
	);
	// The callout from her wrist to the watch shown large: strap, case and face.
	draw(s, [[52, 82], [62, 38]], 0.7);
	draw(s, [[53, 86.5], [99, 34]], 0.7);
	const bubble = ellipse(80, 26, 21, 21, 32);
	loop(s, bubble, 1.4);
	const straps = [box(73, 5.5, 87, 13), box(73, 39, 87, 46.5)];
	for (const strap of straps) dab(s, strap, TAN);
	marks.push(
		onAccent(s, () => {
			for (const strap of straps) loop(s, strap, 1);
			draw(s, [[76, 43], [84, 43]], 0.6);
		}),
	);
	marks.push(face(s, 80, 26, 12));
	const moon: P[] = [...arc(84, -46, 11, 11, 60, 300, 16), ...arc(89.5, -48, 8.5, 10, 255, 115, 12)];
	dab(s, moon, YELLOW);
	marks.push(onAccent(s, () => loop(s, moon, 1.3)));
	stars(s, [[20, -56], [44, -24], [60, -64], [104, -16]]);
	return finish(s, '0 -74 110 224', [bubble], marks.join(''));
}

// 60 x 30, hung from a string: the sign in the bakery window.
function sign(colour: string): string {
	const s = sheet(colour === YELLOW ? 7801 : 7811);
	const board = roundRect(4, 10, 56, 29, 3);
	dab(s, board, colour);
	const marks = onAccent(s, () => {
		loop(s, board, 1.4);
		draw(s, [[14, 10], [30, 1], [46, 10]], 0.9);
		dot(s, 30, 1.4, 1.1);
	});
	return finish(s, '0 0 60 30', [], marks);
}

write('sh-clock-tower', tower());
write('sh-clock-crank', crank());
write('sh-clock-hour', hand(false));
write('sh-clock-minute', hand(true));
write('sh-clock-bakery', bakery());
write('sh-clock-station', station());
write('sh-clock-bus-stop', busStop());
write('sh-clock-open', sign(YELLOW));
write('sh-clock-closed', sign(RED));
