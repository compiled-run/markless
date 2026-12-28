// Wind it back, for the Storage "still there after a reload" sample: a market street at dusk under a clock tower, a fruit stall with a crate of oranges on its top shelf, the stallholder, and the white-haired boy on his hoverboard with the dial that winds time back.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The street is 240 x 300 with the road at y 270. The stall's counter runs x 4 to 100 from y 190; its top shelf is x 70 to 130 at y 106.
const ROAD = 270;
const SHELF = 106;
const ORANGE = '#f2a65a';
const WOOD = '#c98f5a';
const DARK_SKIN = '#9a6444';
const BROWN_SKIN = '#c48a5e';
const WHITE_HAIR = '#f6f2ea';
const TEAL = '#7fd0c0';

/** Runs `marks` and lifts its washes and dark ink out together, so later parts sit in front of it. */
function part(s: Sheet, marks: () => void): string {
	const from = s.wash.length;
	const ink = onAccent(s, marks);
	const wash = s.wash.slice(from);
	s.wash = s.wash.slice(0, from);
	return wash + ink;
}

const orange = (s: Sheet, x: number, y: number, r = 4.2) =>
	part(s, () => {
		const fruit = ellipse(x, y, r, r * 0.95, 14);
		dab(s, fruit, ORANGE);
		loop(s, fruit, 1);
		draw(s, [[x - 0.6, y - r + 0.6], [x + 0.8, y - r - 1.2]], 0.8);
	});

function street(): string {
	const s = sheet(4101);
	const paper: P[][] = [];
	let marks = '';

	// Stars and a thin moon over the roofs.
	for (const [x, y] of [[20, 14], [62, 8], [140, 18], [158, 6], [232, 30], [120, 40]] as P[]) {
		draw(s, [[x - 2, y], [x + 2, y]], 0.7);
		draw(s, [[x, y - 2], [x, y + 2]], 0.7);
	}
	const moon: P[] = [...arc(96, 20, 8, 8, 60, 300, 14), ...arc(100, 18, 6, 7.5, 255, 115, 10)];
	dab(s, moon, YELLOW);
	marks += onAccent(s, () => loop(s, moon, 1));

	// The houses behind the street, their lit windows, and the clock tower.
	const roofs: P[] = [[104, ROAD], [104, 150], [126, 134], [148, 150], [148, 142], [176, 142], [176, ROAD]];
	const far: P[] = [[218, ROAD], [218, 128], [240, 116], [240, ROAD]];
	paper.push(roofs, far);
	loop(s, roofs, 1.3);
	loop(s, far, 1.3);
	for (const [x, y] of [[112, 160], [134, 160], [156, 156], [226, 140]] as P[]) {
		const pane = box(x, y, x + 9, y + 12);
		dab(s, pane, YELLOW);
		marks += onAccent(s, () => {
			loop(s, pane, 0.9);
			draw(s, [[x + 4.5, y], [x + 4.5, y + 12]], 0.6);
		});
	}
	const tower = box(180, 50, 216, ROAD);
	const spire: P[] = [[176, 52], [198, 8], [220, 52]];
	paper.push(tower, spire);
	loop(s, tower, 1.6);
	loop(s, spire, 1.5);
	shade(s, [[198, 12], [220, 52], [204, 52]], -0.9, 2.2);
	for (let y = 64; y < ROAD; y += 12) draw(s, [[180, y], [216, y + 0.3]], 0.45);
	for (let y = 70; y < ROAD; y += 24) draw(s, [[198, y - 6], [198, y + 6]], 0.45);
	const face = ellipse(198, 86, 13, 13, 30);
	dab(s, face, '#fbf3df');
	marks += onAccent(s, () => {
		loop(s, face, 1.4);
		for (let h = 0; h < 12; h++) {
			const a = (h / 12) * Math.PI * 2;
			draw(s, [[198 + Math.sin(a) * 10, 86 - Math.cos(a) * 10], [198 + Math.sin(a) * 11.8, 86 - Math.cos(a) * 11.8]], 0.8);
		}
		draw(s, [[198, 86], [198, 77]], 1.3);
		draw(s, [[198, 86], [205, 89]], 1.6);
		dot(s, 198, 86, 1.2);
	});
	const door = [...arc(198, 236, 9, 10, 180, 360, 10), [207, ROAD] as P, [189, ROAD] as P];
	loop(s, door, 1.2);
	shade(s, door, -0.9, 2);

	// A string of lanterns across the street.
	draw(s, [[132, 54], [156, 66], [180, 62]], 0.7);
	for (const [x, y] of [[142, 60], [156, 66], [170, 64]] as P[]) {
		const lamp = roundRect(x - 3.5, y, x + 3.5, y + 8, 2);
		dab(s, lamp, YELLOW);
		marks += onAccent(s, () => loop(s, lamp, 0.9));
	}

	// The stall: two poles, the striped awning with a scalloped edge, and the top shelf on its bracket.
	for (const x of [6, 100]) {
		const pole = box(x - 2, 40, x + 2, ROAD);
		paper.push(pole);
		loop(s, pole, 1.2);
	}
	const awning: P[] = [[0, 30], [112, 30], [112, 50], [0, 50]];
	paper.push(awning);
	for (let k = 0; k < 7; k++) {
		const x0 = k * 16;
		const stripe: P[] = [[x0, 30], [x0 + 16, 30], [x0 + 16, 50], ...arc(x0 + 8, 50, 8, 5, 0, 180, 10)];
		if (k % 2 === 0) dab(s, stripe, RED);
		else paper.push(arc(x0 + 8, 50, 8, 5, 0, 180, 10));
	}
	marks += onAccent(s, () => {
		for (let k = 0; k < 7; k++) {
			const x0 = k * 16;
			draw(s, [[x0 + 16, 30], [x0 + 16, 50]], 0.8);
			draw(s, arc(x0 + 8, 50, 8, 5, 0, 180, 10), 1.2);
		}
	});
	draw(s, [[0, 30], [112, 30], [112, 50]], 1.6);
	draw(s, [[0, 30], [0, 50]], 1.6);
	const board = box(68, SHELF, 132, SHELF + 5);
	dab(s, board, WOOD);
	marks += onAccent(s, () => {
		loop(s, board, 1.4);
		draw(s, [[74, SHELF + 2.5], [126, SHELF + 2.8]], 0.5);
	});
	draw(s, [[100, SHELF + 5], [120, SHELF + 5], [100, SHELF + 26]], 1.3);

	// The road, its kerb and cobbles.
	draw(s, [[0, ROAD], [240, ROAD + 0.4]], 1.8);
	for (let row = 0; row < 3; row++)
		for (let x = (row % 2) * 9; x < 240; x += 18) {
			const y = ROAD + 5 + row * 8.5;
			draw(s, arc(x + 8, y + 3, 7, 3.2, 180, 360, 8), 0.6);
		}
	return finish(s, '0 0 240 300', paper, marks);
}

// The counter in front of the stallholder: an awning-shaded table of tiered fruit boxes, drawn over her.
function counter(): string {
	const s = sheet(4301);
	const paper: P[][] = [];
	let marks = '';
	const front = box(4, 200, 100, ROAD);
	dab(s, front, WOOD);
	marks += onAccent(s, () => {
		loop(s, front, 1.6);
		for (const y of [218, 236, 254]) draw(s, [[4, y], [100, y + 0.3]], 0.6);
		shade(s, box(88, 202, 99, ROAD - 1), -0.9, 2);
	});
	// Three tiers of fruit along the top: lemons, apples, limes.
	const tiers: [number, number, string][] = [[178, 14, YELLOW], [186, 40, RED], [194, 68, GREEN]];
	for (const [y, x0, colour] of tiers) {
		const tray = box(x0 - 4, y + 8, x0 + 30, 200);
		paper.push(tray);
		for (let i = 0; i < 4; i++) {
			const fruit = ellipse(x0 + 3 + i * 8, y + 5, 4, 3.8, 12);
			dab(s, fruit, colour);
			marks += onAccent(s, () => loop(s, fruit, 0.9));
		}
	}
	for (const [y, x0] of tiers) loop(s, box(x0 - 4, y + 8, x0 + 30, 200), 1.2);
	// A price card on a stick.
	const card = box(50, 206, 80, 222);
	paper.push(card);
	loop(s, card, 1);
	draw(s, [[54, 212], [70, 212.2]], 1.2);
	draw(s, [[54, 217], [64, 217.2]], 0.8);
	return finish(s, '0 0 240 300', paper, marks);
}

// An arm from the shoulder through the elbow to the hand: a sleeve, then the hand in front of it.
function arm(s: Sheet, from: P, elbow: P, hand: P, sleeve: string, skin: string): string {
	const thick = 3.6;
	const side = (a: P, b: P): P => {
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const len = Math.hypot(dx, dy) || 1;
		return [(-dy / len) * thick, (dx / len) * thick];
	};
	const [n1, n2] = [side(from, elbow), side(elbow, hand)];
	const cuff: P = [hand[0] + (elbow[0] - hand[0]) * 0.22, hand[1] + (elbow[1] - hand[1]) * 0.22];
	const n = (p: P, k: P, sign: number): P => [p[0] + k[0] * sign, p[1] + k[1] * sign];
	const body: P[] = [n(from, n1, 1), n(elbow, n1, 1), n(cuff, n2, 1), n(cuff, n2, -1), n(elbow, n1, -1), n(from, n1, -1)];
	return part(s, () => {
		dab(s, body, sleeve);
		loop(s, body, 1.2);
		const palm = ellipse(hand[0], hand[1], 3.4, 3.6, 12);
		dab(s, palm, skin);
		loop(s, palm, 1);
	});
}

// The boy, 70 x 120 per frame, on a hoverboard whose glow reaches y 118: 0 watches with his arms folded, 1 has both hands up to catch.
function boy(): string {
	const s = sheet(4501);
	let marks = '';
	const skin = DARK_SKIN;
	for (const k of [0, 1]) {
		const x = (dx: number) => k * 70 + dx;
		const cx = x(35);

		marks += part(s, () => {
			dab(s, ellipse(cx, 103.5, 25, 4, 20), TEAL);
			const deck = roundRect(x(8), 95, x(62), 100, 2.5);
			dab(s, deck, '#9a9080');
			loop(s, deck, 1.4);
			for (const dx of [18, 52]) loop(s, ellipse(x(dx), 101.5, 3.5, 2, 10), 0.9);
		});

		marks += part(s, () => {
			const legs: P[][] = [
				[[x(26), 66], [x(34.5), 66], [x(33), 91], [x(26), 91]],
				[[x(35.5), 66], [x(44), 66], [x(44), 91], [x(37), 91]],
			];
			for (const leg of legs) {
				dab(s, leg, '#8f8a9e');
				loop(s, leg, 1.2);
			}
			for (const b of [roundRect(x(23), 89, x(34), 95, 2), roundRect(x(36), 89, x(47), 95, 2)]) {
				dab(s, b, WOOD);
				loop(s, b, 1.2);
			}
		});

		marks += part(s, () => {
			const neck = box(cx - 3, 31, cx + 3, 41);
			dab(s, neck, skin);
			loop(s, neck, 1);
			const jacket: P[] = [[x(22), 40], [x(48), 40], [x(47), 68], [x(23), 68]];
			dab(s, jacket, BLUE);
			loop(s, jacket, 1.4);
			draw(s, [[x(28), 39], [x(35), 50], [x(42), 39]], 1);
			draw(s, [[x(35), 50], [x(35), 67]], 0.7);
			draw(s, [[x(24), 41], [x(46), 64]], 2);
		});

		if (k === 0) {
			marks += arm(s, [x(23), 43], [x(19), 58], [x(41), 55], BLUE, skin);
			marks += arm(s, [x(47), 43], [x(51), 59], [x(29), 57], BLUE, skin);
		} else {
			marks += arm(s, [x(24), 42], [x(14), 20], [x(18), -7], BLUE, skin);
			marks += arm(s, [x(46), 42], [x(56), 20], [x(52), -7], BLUE, skin);
		}

		marks += part(s, () => {
			for (const side of [-1, 1]) {
				const ear = ellipse(cx + side * 9.4, 25, 2.6, 3.6, 10);
				dab(s, ear, skin);
				loop(s, ear, 1);
			}
			const head = ellipse(cx, 24, 9.5, 11, 30);
			dab(s, head, skin);
			loop(s, head, 1.4);
			for (const side of [-1, 1]) {
				dab(s, ellipse(cx + side * 4.4, 27.2, 1.8, 0.8, 8), WHITE_HAIR);
				dot(s, cx + side * 3.8, 23, 1.25);
				draw(s, [[cx + side * 6, 18.8], [cx + side * 1.6, 19.8]], 1.2);
			}
			draw(s, [[cx - 0.5, 24], [cx - 1.5, 28], [cx + 0.8, 28.3]], 0.9);
			if (k === 0) draw(s, [[cx - 3.5, 31], [cx + 1, 31.6], [cx + 4, 30]], 1.1);
			else draw(s, arc(cx, 29.5, 4, 2.4, 10, 170, 8), 1.1);
			// White hair, short at the sides, swept up and back in a tall crest.
			const crest: P[] = [[cx - 9.5, 20], [cx - 9, 11], [cx - 5, 4], [cx - 1, 0], [cx + 4, -3], [cx + 10, -4], [cx + 15, -2], [cx + 11, 1], [cx + 14, 4], [cx + 9.5, 7], [cx + 9.8, 20], [cx + 6, 14.5], [cx + 1, 15.5], [cx - 4, 14.5]];
			dab(s, crest, WHITE_HAIR);
			loop(s, crest, 1.3);
			for (const strand of [[[cx - 5, 12], [cx - 2, 4], [cx + 4, 0]], [[cx, 12.5], [cx + 4, 4], [cx + 10, 0]], [[cx + 5, 12], [cx + 8, 6], [cx + 12, 3]]] as P[][]) draw(s, strand, 0.6);
		});
	}
	return finish(s, '0 -10 140 120', [], marks);
}

// The dial on his chest strap, 24 x 24 per frame: 0 at rest, 1 glowing with its hand wound back and the arrow that says so.
function dial(): string {
	const s = sheet(4701);
	let marks = '';
	for (const k of [0, 1]) {
		const cx = k * 24 + 12;
		marks += part(s, () => {
			if (k) dab(s, ellipse(cx, 12, 11.4, 11.4, 26), TEAL);
			const ring = ellipse(cx, 12, 9.5, 9.5, 26);
			dab(s, ring, k ? '#c8f2e8' : '#d9d3c6');
			loop(s, ring, 1.3);
			loop(s, ellipse(cx, 12, 6.5, 6.5, 20), 0.7);
			for (let h = 0; h < 4; h++) {
				const a = (h / 4) * Math.PI * 2;
				draw(s, [[cx + Math.sin(a) * 7.5, 12 - Math.cos(a) * 7.5], [cx + Math.sin(a) * 9, 12 - Math.cos(a) * 9]], 0.9);
			}
			const turn = k ? -Math.PI / 2 : 0;
			draw(s, [[cx, 12], [cx + Math.sin(turn) * 6, 12 - Math.cos(turn) * 6]], 1.5);
			dot(s, cx, 12, 1.1);
			if (k) {
				draw(s, arc(cx, 12, 4, 4, 280, 190, 6), 0.8);
				draw(s, [[cx - 4.8, 8.6], [cx - 4, 11.6], [cx - 1.4, 10.6]], 0.8);
			}
		});
	}
	return finish(s, '0 0 48 24', [], marks);
}

// The stallholder, 70 x 90 per frame from the waist up: 0 at her counter, 1 hands to her face, 2 both arms up and cheering.
function stallholder(): string {
	const s = sheet(4901);
	let marks = '';
	const cardigan = '#b9a3d6';
	const skin = BROWN_SKIN;
	for (const k of [0, 1, 2]) {
		const x = (dx: number) => k * 70 + dx;
		const cx = x(35);

		marks += part(s, () => {
			const body: P[] = [[x(18), 56], [x(52), 56], [x(56), 90], [x(14), 90]];
			dab(s, body, cardigan);
			loop(s, body, 1.4);
			draw(s, [[cx, 60], [cx, 90]], 0.8);
			for (const y of [68, 78]) dot(s, cx + 2.5, y, 0.9);
		});

		// The scarf over her head and round her shoulders, a grey fringe, glasses and the lines of her face.
		marks += part(s, () => {
			const drape: P[] = [[cx - 16, 30], [cx - 12, 17], [cx, 11], [cx + 12, 17], [cx + 16, 30], [cx + 19, 57], [cx - 19, 57]];
			dab(s, drape, PINK);
			loop(s, drape, 1.4);
			draw(s, [[cx - 12, 47], [cx, 57], [cx + 12, 47]], 0.9);
			const face = ellipse(cx, 36, 10, 12, 30);
			dab(s, face, skin);
			const fringe: P[] = [[cx - 9.5, 31], [cx - 6, 25.5], [cx, 24.4], [cx + 6, 25.5], [cx + 9.5, 31], [cx + 5, 28], [cx - 5, 28]];
			dab(s, fringe, '#dedad2');
			loop(s, face, 1.3);
			draw(s, [[cx - 9.5, 31], [cx - 6, 25.5], [cx, 24.4], [cx + 6, 25.5], [cx + 9.5, 31]], 0.7);
			for (const side of [-1, 1]) {
				loop(s, ellipse(cx + side * 4.4, 34, 3.4, 3, 14), 0.9);
				dot(s, cx + side * 4.4, 34.3, k === 1 ? 1.3 : 0.95);
				draw(s, [[cx + side * 8.6, 38.5], [cx + side * 7.2, 40]], 0.6);
			}
			draw(s, [[cx - 1, 33.6], [cx + 1, 33.6]], 0.8);
			draw(s, [[cx - 0.4, 36.4], [cx - 1.4, 40], [cx + 0.8, 40.3]], 0.9);
			if (k === 0) draw(s, arc(cx, 42.4, 4, 2, 15, 165, 8), 1.1);
			if (k === 1) loop(s, ellipse(cx, 44.5, 2, 2.6, 10), 1);
			if (k === 2) {
				const mouth = arc(cx, 42, 5, 4.4, 0, 180, 10);
				dab(s, mouth, '#7a3a34');
				loop(s, mouth, 1.1);
			}
		});

		if (k === 0) {
			marks += arm(s, [x(19), 60], [x(13), 76], [x(22), 89], '#b9a3d6', skin);
			marks += arm(s, [x(51), 60], [x(57), 76], [x(48), 89], cardigan, skin);
		}
		if (k === 1) {
			marks += arm(s, [x(19), 60], [x(12), 50], [x(20), 32], cardigan, skin);
			marks += arm(s, [x(51), 60], [x(58), 50], [x(50), 32], cardigan, skin);
		}
		if (k === 2) {
			marks += arm(s, [x(19), 60], [x(7), 40], [x(10), 14], cardigan, skin);
			marks += arm(s, [x(51), 60], [x(63), 40], [x(60), 14], cardigan, skin);
		}
	}
	return finish(s, '0 0 210 90', [], marks);
}

// The crate, 44 x 30 per frame: 0 whole and heaped with oranges, 1 smashed flat with its slats split.
function crate(): string {
	const s = sheet(5101);
	let marks = '';
	for (const [x, y] of [[8, 9], [16, 7], [24, 6], [32, 7], [12, 5], [28, 4], [20, 3], [36, 9]] as P[]) marks += orange(s, x, y, 4.3);
	marks += part(s, () => {
		const sides = box(2, 9, 42, 30);
		dab(s, sides, WOOD);
		loop(s, sides, 1.5);
		for (const y of [16, 23]) draw(s, [[2, y], [42, y + 0.2]], 0.8);
		for (const xx of [6, 38]) draw(s, [[xx, 9], [xx, 30]], 0.9);
		shade(s, box(34, 10, 41, 29), -0.9, 1.8);
	});
	for (const [x, y] of [[60, 24], [71, 22]] as P[]) marks += orange(s, x, y, 4);
	marks += part(s, () => {
		const slats: P[][] = [
			[[46, 24], [66, 21], [67, 25], [47, 28.5]],
			[[62, 26], [86, 25], [86, 29], [62, 30]],
			[[47, 30], [57, 18], [60, 20], [51, 30]],
			[[73, 21], [82, 17], [84, 20], [75, 23.5]],
		];
		for (const slat of slats) {
			dab(s, slat, WOOD);
			loop(s, slat, 1.3);
		}
		draw(s, [[54, 23], [56, 25], [55, 27]], 0.7);
	});
	return finish(s, '0 0 88 30', [], marks);
}


// The loose oranges after the smash, 120 x 16, rolled out along the road both ways.
function rolled(): string {
	const s = sheet(5301);
	let marks = '';
	for (const [x, y] of [[6, 10], [20, 12], [34, 9], [84, 11], [98, 9], [112, 12], [48, 12]] as P[]) marks += orange(s, x, y, 4.2);
	return finish(s, '0 0 120 16', [], marks);
}

write('sg-wind-back-street', street());
write('sg-wind-back-counter', counter());
write('sg-wind-back-boy', boy());
write('sg-wind-back-dial', dial());
write('sg-wind-back-seller', stallholder());
write('sg-wind-back-crate', crate());
write('sg-wind-back-rolled', rolled());
