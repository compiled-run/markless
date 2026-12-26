// The claw machine, for the Async "when loading fails" sample: the cabinet with an empty heap and a prize bin, the five plush toys and last visit's duck, the bin's front panel, and the claw open and shut.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The machine is 240 x 352: the sign at y 6 to 42, the glass at x 18 to 222, y 46 to 212 with the rail at y 50 and the prize bin at x 20 to 56 from y 156, the panel's screen at x 22 to 124, y 220 to 252 with the Drop button at x 128 to 212, the chute at x 22 to 110, y 266 to 334 and the coin slot at x 150 to 200.
const TOAST = '#e9c58a';
const CLOUD = '#e3e9f2';
const PLUM = '#c9a7e0';

// One plush toy, about 36 across, centred on (cx, cy).
function toy(s: Sheet, k: number, cx: number, cy: number): string {
	const at = (pts: [number, number][]): P[] => pts.map(([x, y]) => [cx + x, cy + y]);
	const face = (y = 0, gap = 5) => {
		dot(s, cx - gap, cy + y, 1.3);
		dot(s, cx + gap, cy + y, 1.3);
		draw(s, arc(cx, cy + y + 2, 3, 2, 20, 160, 6), 0.8);
	};
	if (k === 0) {
		const body: P[] = [...arc(cx - 2, cy + 2, 15, 11, 150, 390, 20), ...at([[12, 4], [17, -4], [18, 4], [14, 10]])];
		dab(s, body, BLUE);
		return onAccent(s, () => {
			loop(s, at([[-17, 8], [-12, -6], [0, -9], [11, -4], [16, -10], [19, -2], [14, 6], [4, 12], [-12, 12]]), 1.3);
			draw(s, at([[-14, 5], [10, 5]]), 0.6);
			dot(s, cx - 8, cy - 1, 1.3);
			draw(s, at([[-4, -9], [-4, -15], [-8, -18]]), 0.8);
			draw(s, at([[-4, -15], [0, -18]]), 0.8);
		});
	}
	if (k === 1) {
		const head = [...arc(cx, cy - 2, 13, 13, 180, 360, 16), ...at([[13, 4], [-13, 4]])];
		dab(s, head, PINK);
		return onAccent(s, () => {
			loop(s, head, 1.3);
			for (const x of [-11, -4, 4, 11]) draw(s, at([[x, 4], [x - 2, 9], [x + 1, 13], [x - 1, 17]]), 1.3);
			face(-3, 5);
		});
	}
	if (k === 2) {
		const slice = at([[-13, 16], [-13, -4], [-17, -10], [-10, -17], [10, -17], [17, -10], [13, -4], [13, 16]]);
		dab(s, slice, TOAST);
		return onAccent(s, () => {
			loop(s, slice, 1.4);
			loop(s, at([[-9, 13], [-9, -5], [-12, -10], [-7, -13], [7, -13], [12, -10], [9, -5], [9, 13]]), 0.6);
			face(1, 5);
		});
	}
	if (k === 3) {
		const stem = [...arc(cx, cy - 6, 7, 10, 180, 360, 10), ...at([[7, 8], [-7, 8]])];
		const pot = at([[-10, 8], [10, 8], [8, 18], [-8, 18]]);
		const arms = [at([[-7, 0], [-13, 0], [-13, -8], [-10, -8], [-10, -3], [-7, -3]]), at([[7, 2], [13, 2], [13, -6], [10, -6], [10, -1], [7, -1]])];
		dab(s, pot, RED);
		for (const part of [stem, ...arms]) dab(s, part, GREEN);
		return onAccent(s, () => {
			for (const part of [stem, ...arms, pot]) loop(s, part, 1.2);
			face(-5, 3);
			for (const [x, y] of [[-3, 3], [4, -12], [3, 4]]) draw(s, at([[x, y], [x + 1.5, y - 1.5]]), 0.5);
		});
	}
	if (k === 5) {
		const body = [...arc(cx - 1, cy + 5, 15, 10, 0, 180, 14), ...at([[-16, 4], [-6, 2]]), ...arc(cx + 2, cy - 6, 8, 8, 160, 380, 12), ...at([[10, 4], [14, 5]])];
		const beak = at([[9, -8], [17, -6], [9, -3]]);
		dab(s, body, YELLOW);
		dab(s, beak, RED);
		return onAccent(s, () => {
			loop(s, body, 1.3);
			loop(s, beak, 1);
			dot(s, cx + 4, cy - 9, 1.3);
			draw(s, at([[-8, 6], [-1, 9], [5, 6]]), 0.7);
		});
	}
	const puff = [...arc(cx - 8, cy + 2, 8, 8, 90, 270, 8), ...arc(cx - 2, cy - 6, 9, 8, 180, 330, 8), ...arc(cx + 9, cy - 1, 8, 8, 250, 450, 10)];
	dab(s, puff, CLOUD);
	return onAccent(s, () => {
		loop(s, puff, 1.3);
		dot(s, cx - 5, cy - 1, 1.2);
		dot(s, cx + 5, cy - 1, 1.2);
		draw(s, at([[-8, -5], [-3, -3]]), 1);
		draw(s, at([[8, -5], [3, -3]]), 1);
		draw(s, arc(cx, cy + 6, 3, 2, 200, 340, 6), 0.8);
	});
}

function machine(): string {
	const s = sheet(6101);
	let marks = '';
	const cabinet = roundRect(8, 4, 232, 348, 8);
	const sign = roundRect(14, 8, 226, 42, 6);
	const glass = box(18, 46, 222, 212);
	const screen = roundRect(22, 220, 124, 252, 3);
	const chute = roundRect(22, 266, 110, 334, 4);
	const body: P[][] = [box(8, 212, 232, 348), box(8, 4, 232, 46)];
	for (const part of body) dab(s, part, PLUM);
	dab(s, sign, PINK);
	dab(s, screen, GREEN);
	marks += onAccent(s, () => {
		loop(s, cabinet, 2);
		loop(s, sign, 1.4);
		for (let x = 24; x <= 216; x += 16) {
			const bulb = ellipse(x, 14, 2.6, 2.6, 10);
			loop(s, bulb, 0.8);
			loop(s, ellipse(x, 36, 2.6, 2.6, 10), 0.8);
		}
		const star = Array.from({ length: 10 }, (_, i): P => {
			const r = i % 2 ? 4 : 9;
			const a = (i * Math.PI) / 5 - Math.PI / 2;
			return [120 + Math.cos(a) * r, 25 + Math.sin(a) * r];
		});
		loop(s, star, 1.2);
		for (const x of [96, 144]) loop(s, ellipse(x, 25, 3.5, 3.5, 12), 1);
		loop(s, screen, 1.3);
		draw(s, [[8, 212], [232, 212.4]], 1.6);
		draw(s, [[8, 260], [232, 260.3]], 1.1);
		loop(s, roundRect(150, 266, 200, 290, 3), 1.2);
		loop(s, roundRect(172, 270, 178, 286, 2), 0.9);
		draw(s, arc(162, 278, 4, 4, 0, 360, 12), 0.8);
		shade(s, box(214, 216, 230, 346), -0.9, 2.2);
	});
	for (const bulb of [24, 40, 56, 72, 168, 184, 200, 216].flatMap((x) => [ellipse(x, 14, 2.2, 2.2, 8), ellipse(x, 36, 2.2, 2.2, 8)])) dab(s, bulb, YELLOW);

	// Behind the glass: the rail, the heap the toys sit on, and the prize bin's back and rim.
	loop(s, glass, 1.6);
	draw(s, [[18, 50], [222, 50.3]], 2);
	draw(s, [[18, 54], [222, 54.2]], 0.7);
	draw(s, [[60, 60], [74, 80]], 0.6);
	draw(s, [[66, 60], [76, 74]], 0.6);
	const heap: P[] = [[56, 212], [56, 196], [90, 186], [140, 182], [190, 186], [222, 194], [222, 212]];
	draw(s, heap.slice(1, -1), 1);
	shade(s, heap, -0.9, 3.4);
	draw(s, [[20, 150], [56, 150.3]], 1.4);
	draw(s, [[20, 150], [20, 212]], 1);
	draw(s, [[56, 150], [56, 212]], 1);

	// The chute, dark inside, with its flap.
	const hole = roundRect(26, 270, 106, 330, 3);
	marks += onAccent(s, () => loop(s, chute, 1.4));
	loop(s, hole, 1);
	shade(s, roundRect(26, 270, 106, 296, 3), -0.6, 2);
	draw(s, [[26, 296], [106, 296.3]], 1.2);
	return finish(s, '0 0 240 352', [cabinet, chute], marks);
}

// The toys, 44 x 44 frames: whale, octopus, toast, cactus, cloud, then the duck from your last visit.
function toys(): string {
	const s = sheet(6301);
	let marks = '';
	for (let k = 0; k < 6; k++) marks += toy(s, k, k * 44 + 22, 22);
	return finish(s, '0 0 264 44', [], marks);
}

// The prize bin's front panel, 36 x 56: the toys fall in behind it.
function bin(): string {
	const s = sheet(6401);
	const front = box(1, 2, 35, 56);
	dab(s, front, PINK);
	const marks = onAccent(s, () => {
		loop(s, front, 1.4);
		const star = Array.from({ length: 10 }, (_, i): P => {
			const r = i % 2 ? 4 : 9;
			const a = (i * Math.PI) / 5 - Math.PI / 2;
			return [18 + Math.cos(a) * r, 24 + Math.sin(a) * r];
		});
		loop(s, star, 1.1);
		draw(s, [[6, 44], [30, 44.3]], 0.6);
	});
	return finish(s, '0 0 36 56', [front], marks);
}

// The claw's cable and hub, 20 x 130: the arms pivot at (5, 127) and (15, 127).
function hook(): string {
	const s = sheet(6501);
	draw(s, [[10, 0], [10, 120]], 1.2);
	const hub = roundRect(2, 118, 18, 130, 3);
	dab(s, hub, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, hub, 1.3);
		for (const x of [5, 15]) loop(s, ellipse(x, 127, 1.3, 1.3, 8), 0.7);
	});
	return finish(s, '0 0 20 130', [], marks);
}

// The arms, 12 x 36 frames: the left one hanging from its pivot at (3.5, 2.5) with its tip hooked inward, then the right one, mirrored, pivoting at (8.5, 2.5).
function arm(): string {
	const s = sheet(6551);
	const left: P[] = [[2, 2], [0.6, 13], [1.4, 25], [2.6, 32], [6, 32.6], [10, 30], [10.4, 28], [6, 29.4], [4.6, 24], [3.8, 13], [5, 3]];
	let marks = '';
	const shapes: P[][] = [];
	for (const shape of [left, left.map(([x, y]): P => [24 - x, y])]) {
		shapes.push(shape);
		dab(s, shape, '#d8d2c6');
		marks += onAccent(s, () => loop(s, shape, 1.1));
	}
	return finish(s, '0 0 24 36', shapes, marks);
}

// The Drop button, 60 x 44 frames with room round the ring so no ink is cut off: a pink dome in a dark ring, then the dome pressed down.
function dome(): string {
	const s = sheet(6601);
	let marks = '';
	for (let f = 0; f < 2; f++) {
		const cx = f * 60 + 30;
		const ring = ellipse(cx, 26, 20, 14, 30);
		const cap = [...arc(cx, f ? 26 : 24, 15, f ? 7 : 13, 180, 360, 18), ...arc(cx, 26, 15, 6, 0, 180, 12)];
		dab(s, ring, '#9a9080');
		dab(s, cap, PINK);
		marks += onAccent(s, () => {
			loop(s, ring, 1.4);
			loop(s, cap, 1.3);
			if (!f) draw(s, arc(cx - 3, 18, 7, 5, 200, 260, 6), 1);
			shade(s, [...arc(cx, 26, 20, 14, 10, 170, 12)], -0.9, 1.8);
		});
	}
	return finish(s, '0 0 120 44', [], marks);
}

// The coin slot lit up, 80 x 48: a glow round the slot at the top, a blank plate below for "Insert coin".
function slot(): string {
	const s = sheet(6651);
	const glow = roundRect(12, 2, 68, 30, 6);
	const plate = roundRect(6, 33, 74, 47, 3);
	dab(s, glow, YELLOW);
	dab(s, plate, '#fbf6ea');
	const marks = onAccent(s, () => {
		loop(s, roundRect(15, 4, 65, 28, 3), 1.2);
		loop(s, roundRect(37, 8, 43, 24, 2), 1);
		draw(s, arc(27, 16, 4, 4, 0, 360, 12), 0.8);
		loop(s, plate, 1.1);
		for (const [dx, dy] of [[-30, -10], [30, -10], [-31, 10], [31, 10]]) draw(s, [[40 + dx, 16 + dy], [40 + dx * 1.12, 16 + dy * 1.25]], 0.8);
	});
	return finish(s, '0 0 80 48', [plate], marks);
}

// A coin, 12 x 12.
function coin(): string {
	const s = sheet(6701);
	const face = ellipse(6, 6, 5, 5, 16);
	dab(s, face, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, face, 1);
		loop(s, ellipse(6, 6, 3, 3, 12), 0.6);
	});
	return finish(s, '0 0 12 12', [], marks);
}

write('as-claw-machine', machine());
write('as-claw-toys', toys());
write('as-claw-bin', bin());
write('as-claw-hook', hook());
write('as-claw-arm', arm());
write('as-claw-drop', dome());
write('as-claw-slot', slot());
write('as-claw-coin', coin());
