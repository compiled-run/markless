// The guard for the Conditionals "@else if" variants: a vault at night, a guard on a stool asleep, wondering or shouting, and the thief you drag.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 170 with the floor at y 150; the guard sits at x 30 to 80, the gem behind him on the left.
const FLOOR = 150;
const VIEW = '0 0 240 170';

function vault(): string {
	const s = sheet(7701);
	draw(s, [[0, FLOOR], [240, FLOOR + 0.5]], 1.8);
	for (let x = 0; x < 240; x += 24) draw(s, [[x, FLOOR], [x - 8, 170]], 0.9);
	draw(s, [[0, 160], [240, 160.4]], 0.9);
	draw(s, [[0, 112], [240, 112.5]], 1);
	draw(s, [[0, 117], [240, 117.5]], 0.8);

	// The gem on its pedestal, behind the guard.
	loop(s, [[6, FLOOR], [6, 96], [26, 96], [26, FLOOR]], 1.4);
	loop(s, [[2, 96], [30, 96], [30, 90], [2, 90]], 1.3);
	const gem: P[] = [[8, 78], [12, 70], [20, 70], [24, 78], [16, 89]];
	dab(s, gem, PINK);
	const gemInk = onAccent(s, () => {
		loop(s, gem, 1.3);
		draw(s, [[8, 78], [24, 78]], 0.8);
		draw(s, [[12, 70], [14, 78], [16, 89]], 0.7);
		draw(s, [[20, 70], [18, 78], [16, 89]], 0.7);
	});
	for (const [x, y] of [[4, 64], [30, 66]] as P[]) {
		draw(s, [[x - 3, y], [x + 3, y]], 0.9);
		draw(s, [[x, y - 3], [x, y + 3]], 0.9);
	}

	// A lamp on a chain over the room, and a barred window with the night through it.
	draw(s, [[150, 0], [150, 22]], 1);
	const glass: P[] = [[143, 28], [157, 28], [155, 42], [145, 42]];
	dab(s, glass, YELLOW);
	const lampInk = onAccent(s, () => loop(s, glass, 1.2));
	draw(s, [[140, 28], [150, 20], [160, 28]], 1.3);
	draw(s, [[144, 42], [156, 42]], 1.3);
	for (const r of [22, 30]) draw(s, arc(150, 36, r, r * 0.7, 30, 150, 10), 0.6);
	const window: P[] = [[196, 30], ...arc(211, 30, 15, 12, 180, 360, 10), [226, 70], [196, 70]];
	loop(s, window, 1.4);
	for (const x of [206, 216]) draw(s, [[x, 20], [x, 70]], 1.2);
	draw(s, [[194, 72], [228, 72]], 1.4);
	return finish(s, VIEW, [glass], gemInk + lampInk, [window]);
}

type Mood = 'asleep' | 'wary' | 'alert';

// The guard on his stool; his face, spear and the bubble over his head change with his mood.
function guard(mood: Mood): string {
	const s = sheet(7731);
	// The stool.
	loop(s, [[36, 128], [76, 128], [76, 133], [36, 133]], 1.3);
	for (const [a, b] of [[40, 34], [72, 78]]) draw(s, [[a, 133], [b, FLOOR]], 1.4);

	const slump = mood === 'asleep' ? 6 : 0;
	const cx = 56;
	const cy = 70 + slump;
	const armour: P[] = [[40, 128], [42, 96 + slump], [56, 90 + slump], [70, 96 + slump], [72, 128]];
	dab(s, armour, BLUE);
	const helmet: P[] = [...arc(cx, cy - 2, 15, 15, 180, 360, 12), [cx + 15, cy - 2], [cx - 15, cy - 2]];
	dab(s, helmet, BLUE);
	const plate = onAccent(s, () => {
		loop(s, armour, 1.5);
		draw(s, [[44, 112], [68, 112]], 1);
		loop(s, helmet, 1.4);
		draw(s, [[cx - 16, cy - 2], [cx + 16, cy - 2]], 1.3);
		shade(s, [[58, 98 + slump], [70, 98 + slump], [71, 126], [58, 126]], -0.9, 2.6);
	});
	// Crest on the helmet, legs, the face.
	draw(s, [[cx, cy - 17], [cx - 2, cy - 24], [cx + 6, cy - 26]], 1.2);
	for (const x of [46, 64]) draw(s, [[x, 128], [x + (x < 56 ? -2 : 2), FLOOR - 1]], 1.6);
	for (const x of [44, 66]) draw(s, [[x - 5, FLOOR - 1], [x + 5, FLOOR - 1]], 1.6);
	const face = ellipse(cx, cy + 8, 12, 11, 20);
	loop(s, face, 1.4);
	const ey = cy + 6;
	if (mood === 'asleep') {
		for (const x of [cx - 5, cx + 5]) draw(s, arc(x, ey - 1, 3, 2, 20, 160, 6), 1.1);
		loop(s, ellipse(cx, cy + 14, 2, 2.4, 8), 1);
	}
	if (mood === 'wary') {
		draw(s, [[cx - 8, ey], [cx - 2, ey]], 1.2);
		loop(s, ellipse(cx + 5, ey, 2.6, 2.8, 10), 1);
		dot(s, cx + 5, ey + 0.5, 1.1);
		draw(s, [[cx - 4, cy + 14], [cx + 4, cy + 13]], 1.1);
	}
	if (mood === 'alert') {
		for (const x of [cx - 5, cx + 5]) {
			loop(s, ellipse(x, ey, 3.2, 3.6, 10), 1);
			dot(s, x, ey, 1.2);
			draw(s, [[x - 4, ey - 6], [x + 3, ey - 5]], 1.1);
		}
		loop(s, ellipse(cx, cy + 15, 3.4, 2.6, 10), 1.1);
	}

	// The spear: leaning on his shoulder asleep, upright when he wonders, levelled at you when he shouts.
	const spear: [P, P] = mood === 'asleep' ? [[90, FLOOR], [100, 52]] : mood === 'wary' ? [[92, FLOOR], [94, 60]] : [[60, 106], [126, 96]];
	draw(s, [spear[0], spear[1]], 1.5);
	const [dx, dy] = [spear[1][0] - spear[0][0], spear[1][1] - spear[0][1]];
	const len = Math.hypot(dx, dy);
	const [ux, uy] = [dx / len, dy / len];
	const tip = spear[1];
	loop(s, [[tip[0] + ux * 10, tip[1] + uy * 10], [tip[0] - uy * 4, tip[1] + ux * 4], [tip[0] + uy * 4, tip[1] - ux * 4]], 1.2);
	if (mood !== 'asleep') draw(s, [[spear[0][0] + ux * len * 0.55 - uy * 3, spear[0][1] + uy * len * 0.55 + ux * 3], [70, 104]], 1.4);

	bubble(s, mood);
	return finish(s, VIEW, [face], plate);
}

// What floats over his head: Zzz, or a bubble with ? or !.
function bubble(s: Sheet, mood: Mood) {
	if (mood === 'asleep') {
		const z = (x: number, y: number, k: number) => draw(s, [[x, y], [x + k, y], [x, y + k], [x + k, y + k]], 1.3);
		z(76, 46, 7);
		z(88, 34, 9);
		z(102, 18, 11);
		return;
	}
	const ball = arc(86, 34, 16, 14, 0, 360, 22);
	const tail: P[] = [[76, 44], [70, 56], [82, 46]];
	draw(s, tail, 1.3);
	loop(s, ball, 1.5);
	if (mood === 'wary') {
		draw(s, [...arc(86, 28, 6, 6, 190, 400, 10), [86, 36], [86, 38]], 2.6);
		dot(s, 86, 43, 2);
	} else {
		draw(s, [[86, 22], [86, 37]], 3.2);
		dot(s, 86, 43, 2.2);
		for (const [a, b] of [[[64, 22], [58, 16]], [[108, 22], [114, 16]], [[106, 44], [113, 48]]] as [P, P][]) draw(s, [a, b], 1.2);
	}
}

// The thief on tiptoe, 40 x 56, front on, for the slider's thumb.
function thief(): string {
	const s = sheet(7801);
	const hood: P[] = [[8, 22], ...arc(20, 18, 12, 14, 180, 360, 12), [32, 22], [30, 30], [10, 30]];
	const cloak: P[] = [[10, 28], [30, 28], [34, 44], [6, 44]];
	dab(s, hood, GREEN);
	dab(s, cloak, GREEN);
	dab(s, ellipse(20, 20, 7, 7, 14), '#fbf6ea');
	const marks = onAccent(s, () => {
		loop(s, hood, 1.3);
		loop(s, cloak, 1.3);
		loop(s, ellipse(20, 20, 7, 7, 14), 1.1);
		draw(s, [[14, 19], [26, 19]], 2.2);
		dot(s, 17, 19, 0.6);
		dot(s, 23, 19, 0.6);
		draw(s, [[18, 24], [22, 24]], 0.9);
		draw(s, [[20, 28], [20, 43]], 0.7);
	});
	// Arms out for balance, legs on tiptoe.
	draw(s, [[10, 32], [2, 28], [0, 22]], 1.3);
	draw(s, [[30, 32], [38, 28], [40, 22]], 1.3);
	draw(s, [[14, 44], [12, 52], [14, 55]], 1.4);
	draw(s, [[26, 44], [28, 52], [26, 55]], 1.4);
	return finish(s, '0 0 40 56', [ellipse(20, 20, 7, 7, 14)], marks);
}

write('elseif-guard-vault', vault());
for (const mood of ['asleep', 'wary', 'alert'] as const) write(`elseif-guard-${mood}`, guard(mood));
write('elseif-guard-thief', thief());
