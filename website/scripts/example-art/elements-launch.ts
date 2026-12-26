// The launch button, for the Elements "use what the element can already do" sample: a mission control desk under a long window, the pad and its tower through the right-hand pane, a big red button with its guard flipped up, the rocket in four frames, and the smoke at lift-off.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The room is 240 x 200. The window's glass is x 18 to 222, y 10 to 92, with mullions at x 84 to 88 and 152 to 156; the horizon is y 78 and the pad's deck y 78 at x 186. The console's screens stand on y 108 to 140, its desk runs y 140 to 196, and the red button sits in a 48 x 48 box at x 96, y 142.
const HORIZON = 78;
const DESK = 140;
const FRONT = 196;
const WHITE = '#fbf6ea';
const METAL = '#d9d4c8';
const BIG_RED = '#e5574c';

function room(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	let marks = '';

	// The window: frame, sill and two mullions.
	loop(s, box(14, 6, 226, 96), 1.8);
	loop(s, box(18, 10, 222, 92), 1.1);
	for (const x of [84, 152]) {
		const bar = box(x, 10, x + 4, 92);
		paper.push(bar);
		loop(s, bar, 1.1);
	}
	draw(s, [[10, 96], [230, 96]], 1.6);
	shade(s, box(12, 97, 228, 101), -0.9, 1.4);

	// Outside: the horizon, scrub, a few clouds, a tracking dish in the middle pane, the tower and the pad in the right one.
	for (const [x0, x1] of [[18, 84], [88, 152], [156, 222]] as const) {
		draw(s, [[x0, HORIZON], [x1, HORIZON + 0.3]], 0.9);
		shade(s, box(x0, HORIZON + 1, x1, 92), -0.3, 3.2);
	}
	for (const [x, y, w] of [[36, 26, 16], [62, 40, 10], [110, 22, 14], [176, 18, 9]] as const) draw(s, [...arc(x, y, w, 4, 180, 360, 10), ...arc(x + w * 0.8, y + 1, w * 0.5, 3, 270, 450, 6)], 0.8);
	for (const x of [24, 46, 70, 96, 140, 162]) draw(s, [[x, HORIZON], [x + 1.5, HORIZON - 3], [x + 3, HORIZON]], 0.7);
	draw(s, [[120, HORIZON], [120, 60]], 1.3);
	draw(s, [[114, HORIZON], [120, 64], [126, HORIZON]], 1);
	const dish = [...arc(120, 52, 14, 9, 200, 340, 12), [131, 58], [109, 58]] as P[];
	paper.push(dish);
	loop(s, dish, 1.3);
	draw(s, [[120, 54], [120, 44]], 0.9);
	dot(s, 120, 43, 1.2);

	// The tower: two legs, cross bracing, an arm reaching to the rocket; the pad deck with its flame trench.
	draw(s, [[202, HORIZON], [202, 26]], 1.4);
	draw(s, [[212, HORIZON], [212, 26]], 1.4);
	for (let y = 30; y < HORIZON; y += 8) {
		draw(s, [[202, y], [212, y + 8]], 0.6);
		draw(s, [[212, y], [202, y + 8]], 0.6);
	}
	draw(s, [[202, 26], [212, 26]], 1.2);
	draw(s, [[212, 22], [212, 26]], 1);
	dab(s, ellipse(212, 21, 1.6, 1.6, 8), RED);
	draw(s, [[202, 44], [194, 44]], 1.2);
	const deck = box(168, HORIZON, 218, HORIZON + 4);
	paper.push(deck);
	loop(s, deck, 1.2);
	shade(s, box(176, HORIZON + 4, 196, 90), -0.9, 1.3);
	draw(s, [[176, HORIZON + 4], [176, 90]], 0.8);
	draw(s, [[196, HORIZON + 4], [196, 90]], 0.8);

	// The console: the back panel with two screens and the go board, the sloping desk, its front edge.
	const panel = box(10, 104, 230, DESK);
	paper.push(panel);
	loop(s, panel, 1.6);
	const desk: P[] = [[10, DESK], [230, DESK], [236, FRONT], [4, FRONT]];
	loop(s, desk, 1.6);
	shade(s, box(0, FRONT + 1.5, 240, 200), 0.5, 2.4);
	for (const x0 of [16, 176]) {
		const screen = roundRect(x0, 108, x0 + 48, 136, 4);
		dab(s, screen, GREEN);
		marks += onAccent(s, () => {
			loop(s, screen, 1.3);
			if (x0 === 16) {
				draw(s, [[20, 132], [24, 131], [30, 126], [38, 118], [46, 113]], 0.9);
				for (let x = 46; x < 60; x += 3) dot(s, x, 113 - (x - 46) * 0.3, 0.5);
				draw(s, [[20, 132], [60, 132]], 0.5);
			} else {
				draw(s, Array.from({ length: 21 }, (_, i) => [180 + i * 2, 122 + Math.sin(i / 3.2) * 7] as P), 0.8);
				dot(s, 204, 122 + Math.sin(12 / 3.2) * 7, 1.4);
			}
		});
	}
	const board = box(72, 108, 168, 136);
	loop(s, board, 1.2);
	for (let row = 0; row < 2; row++)
		for (let k = 0; k < 6; k++) {
			const [x, y] = [82 + k * 15.2, 116 + row * 12];
			const lamp = ellipse(x, y, 3, 3, 12);
			dab(s, lamp, GREEN);
			marks += onAccent(s, () => loop(s, lamp, 0.8));
			draw(s, [[x - 4, y + 5.5], [x + 4, y + 5.5]], 0.6);
		}

	// Toggle switches with their label plates, on the left of the desk.
	for (let row = 0; row < 2; row++)
		for (let k = 0; k < 4; k++) {
			const [x, y] = [24 + k * 17 - row * 2, 154 + row * 20];
			loop(s, ellipse(x, y, 4, 2.4, 12), 1);
			draw(s, [[x, y], [x + (k % 2 ? 2 : -2), y - 7]], 1.6);
			dot(s, x + (k % 2 ? 2 : -2), y - 7.5, 1.3);
			draw(s, [[x - 5, y + 6], [x + 5, y + 6]], 0.6);
		}

	// The red button's collar, striped yellow and black, and its clear guard flipped up behind it.
	const collar = ellipse(120, 168, 29, 26, 40);
	dab(s, collar, YELLOW);
	marks += onAccent(s, () => {
		loop(s, collar, 1.4);
		for (let a = 0; a < 360; a += 30) {
			const at = (r: number, d: number): P => [120 + Math.cos(((a + d) * Math.PI) / 180) * r * 1.1, 168 + Math.sin(((a + d) * Math.PI) / 180) * r];
			s.ink += pathOf([at(27.5, 0), at(27.5, 14), at(21, 14), at(21, 0)], true);
		}
	});
	const guard: P[] = [[98, 143], [142, 143], [138, 122], [102, 122]];
	s.wash += `<path fill="${BLUE}" opacity=".3" d="${pathOf(guard, true)}"/>`;
	loop(s, guard, 1.1);
	draw(s, [[106, 126], [110, 138]], 0.6);
	draw(s, [[112, 125], [114, 132]], 0.6);
	for (const x of [104, 136]) loop(s, box(x - 3, 141, x + 3, 145), 0.9);

	// The flights counter's plate, a headset and a mug on the right.
	const plate = roundRect(158, 148, 226, 170, 3);
	dab(s, plate, WHITE);
	marks += onAccent(s, () => loop(s, plate, 1.2));
	draw(s, [...arc(176, 186, 9, 8, 180, 360, 12)], 1.4);
	for (const x of [167, 185]) loop(s, roundRect(x - 3, 182, x + 3, 191, 2), 1.1);
	draw(s, [[185, 188], [194, 190], [200, 186]], 0.8);
	const mug = box(206, 174, 222, 192);
	dab(s, mug, PINK);
	marks += onAccent(s, () => {
		loop(s, mug, 1.3);
		draw(s, arc(222, 183, 5, 5, -80, 80, 8), 1.2);
		draw(s, [[210, 172], [211, 166], [210, 162]], 0.6);
		draw(s, [[216, 171], [217, 165]], 0.6);
	});

	return finish(s, '0 0 240 200', paper, marks);
}

// The red button, two 48 x 48 frames: up, then pushed in.
function button(): string {
	const s = sheet(8201);
	let marks = '';
	for (let f = 0; f < 2; f++) {
		const cx = f * 48 + 24;
		const drop = f * 3;
		const skirt: P[] = [...arc(cx, 28, 20, 9, 0, 180, 14), ...arc(cx, 20 + drop, 20, 9, 180, 0, 14)];
		const cap = ellipse(cx, 20 + drop, 20, 9, 32);
		dab(s, skirt, BIG_RED);
		dab(s, cap, BIG_RED);
		marks += onAccent(s, () => {
			loop(s, skirt, 1.6);
			loop(s, cap, 1.6);
			draw(s, arc(cx - 3, 18 + drop, 11, 4, 200, 280, 8), 1);
			shade(s, [...arc(cx, 28, 20, 9, 20, 160, 10), ...arc(cx, 20 + drop, 20, 9, 160, 20, 10)], -0.9, 1.4);
		});
	}
	return finish(s, '0 0 96 48', [], marks);
}

// The rocket, four 24 x 76 frames: on the pad, lifting off, landing with its legs out, and landed. Its base is y 56 in every frame.
function rocket(): string {
	const s = sheet(8301);
	let marks = '';
	for (let f = 0; f < 4; f++) {
		const cx = f * 24 + 12;
		const legsOut = f >= 2;
		if (f === 1 || f === 2) {
			const long = f === 1 ? 20 : 10;
			const flame: P[] = [[cx - 4, 54], [cx + 4, 54], [cx + 2, 54 + long * 0.6], [cx, 54 + long], [cx - 2, 54 + long * 0.6]];
			const core: P[] = [[cx - 2, 54], [cx + 2, 54], [cx, 54 + long * 0.55]];
			dab(s, flame, YELLOW);
			dab(s, core, PINK);
			marks += onAccent(s, () => loop(s, flame, 0.9));
		}
		const body: P[] = [[cx - 5, 14], [cx + 5, 14], [cx + 5, 50], [cx - 5, 50]];
		const nose: P[] = [[cx - 5, 14], [cx - 3, 7], [cx, 2], [cx + 3, 7], [cx + 5, 14]];
		const band = box(cx - 5, 30, cx + 5, 33);
		const bell: P[] = [[cx - 3, 50], [cx + 3, 50], [cx + 4, 54], [cx - 4, 54]];
		dab(s, body, WHITE);
		dab(s, nose, WHITE);
		dab(s, band, PINK);
		dab(s, bell, METAL);
		marks += onAccent(s, () => {
			loop(s, body, 1.2);
			loop(s, nose, 1.2);
			loop(s, band, 0.8);
			loop(s, bell, 1);
			dot(s, cx, 20, 1.2);
			shade(s, box(cx + 2, 14, cx + 5, 50), -0.9, 1.1);
			for (const side of [-1, 1]) {
				const hip: P = [cx + side * 5, 42];
				if (legsOut) {
					draw(s, [hip, [cx + side * 11, 56]], 1.1);
					draw(s, [[cx + side * 5, 48], [cx + side * 9, 51.5]], 0.8);
					draw(s, [[cx + side * 9.5, 56], [cx + side * 12, 56]], 1.2);
				} else draw(s, [hip, [cx + side * 6, 55]], 1.1);
			}
		});
	}
	return finish(s, '0 0 96 76', [], marks);
}

// The smoke at the pad, 72 x 26: a low bank of cloud either side of the trench.
function smoke(): string {
	const s = sheet(8401);
	const bumps = [[4, 20, 6], [14, 14, 8], [27, 10, 9], [42, 10, 9], [56, 14, 8], [66, 20, 6]] as const;
	const cloud: P[] = [[1, 25], ...bumps.flatMap(([x, y, r]) => arc(x, y + 4, r, r * 0.8, 180, 360, 8)), [71, 25]];
	dab(s, cloud, WHITE);
	const marks = onAccent(s, () => {
		loop(s, cloud, 1);
		for (const [x, y] of [[20, 18], [36, 15], [50, 17]] as const) draw(s, arc(x, y, 4, 2.5, 200, 340, 6), 0.6);
	});
	return finish(s, '0 0 72 26', [], marks);
}

write('el-launch-room', room());
write('el-launch-button', button());
write('el-launch-rocket', rocket());
write('el-launch-smoke', smoke());
