// The tomato kitchen timer for Links "your function can change the page": the desk, the tomato, the laptop on /work and the mug on /break.
// Run from website/: node --experimental-strip-types scripts/example-art/links2-navigate-pomo.ts
import { PINK, YELLOW, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const RED = '#f2917f';
const LEAF = '#a8d58e';
const SCREEN = '#dcefee';
const SHELL = '#c3c9d6';
const MUG = '#a9cdea';
const TEA = '#d9b48c';
const WHITE = '#fbf7ee';

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The desk is 200 x 190, seen a little from above: its back edge at y 64, its front edge at y 172.
function desk(): string {
	const s = sheet(5101);
	draw(s, [[2, 64], [198, 64]], 1.3);
	draw(s, [[2, 172], [198, 172]], 1.7);
	draw(s, [[2, 179], [198, 179]], 1);
	shade(s, box(3, 173, 197, 178.5), -0.9, 3.2);
	return finish(s, '0 0 200 190');
}

// The tomato is 80 x 74: the top half is the dial, the seam is at y 41, the pointer sits under it.
const BODY = ellipse(40, 43, 37, 30, 48);

function tomato(): string {
	const s = sheet(5201);
	const leaves: P[][] = [-172, -128, -52, -8, 150, 30].map((deg) => {
		const a = (deg * Math.PI) / 180;
		const long = deg > 0 ? 9 : 15;
		const [ux, uy] = [Math.cos(a), Math.sin(a) * 0.42];
		const [nx, ny] = [-uy, ux];
		return [[40, 13], [40 + ux * long * 0.5 + nx * 2.6, 13 + uy * long * 0.5 + ny * 2.6], [40 + ux * long, 13 + uy * long], [40 + ux * long * 0.5 - nx * 2.6, 13 + uy * long * 0.5 - ny * 2.6]];
	});
	const stem: P[] = [[38.6, 13], [38.2, 6], [39.8, 3.6], [42, 4.6], [41.4, 13]];
	const pointer: P[] = [[40, 44], [35.8, 51.5], [44.2, 51.5]];
	const marks = onAccent(s, () => {
		dab(s, BODY, RED);
		dab(s, ellipse(22, 24, 6, 3.4, 16), WHITE);
		loop(s, BODY, 1.8);
		draw(s, [[4.5, 39], [16, 41.6], [40, 42.8], [64, 41.6], [75.5, 39]], 1.3);
		draw(s, [[5.5, 29], [16, 31.6], [40, 32.6], [64, 31.6], [74.5, 29]], 0.7);
		draw(s, [[30, 17], [25, 22], [23, 27]], 0.8);
		draw(s, [[50, 17], [55, 22], [57, 27]], 0.8);
		for (const leaf of leaves) {
			dab(s, leaf, LEAF);
			loop(s, leaf, 1);
		}
		dab(s, stem, LEAF);
		loop(s, stem, 1.1);
		dab(s, pointer, '#2d2a24');
		loop(s, pointer, 1);
		shade(s, [...arc(40, 43, 34, 27, 15, 150, 14), [30, 66], [55, 62], [68, 50]], -0.9, 2.4);
	});
	return finish(s, '0 0 80 74', [BODY], marks);
}

// The laptop is 92 x 60: the lid with a page of code, the keyboard deck below it.
function laptop(): string {
	const s = sheet(5401);
	const lid = roundRect(13, 1, 79, 46, 3);
	const glass = roundRect(17, 5, 75, 42, 1.5);
	const deck: P[] = [[11, 47], [81, 47], [91, 58], [1, 58]];
	const code: [number, number, number, string][] = [
		[22, 10, 46, PINK], [26, 15, 58, SCREEN], [26, 20, 50, YELLOW], [30, 25, 66, SCREEN],
		[30, 30, 54, PINK], [26, 35, 44, YELLOW], [22, 39, 32, SCREEN],
	];
	const marks = onAccent(s, () => {
		dab(s, lid, SHELL);
		dab(s, glass, WHITE);
		dab(s, deck, SHELL);
		loop(s, lid, 1.6);
		loop(s, glass, 1.1);
		for (const [x0, y, x1, colour] of code) {
			if (colour !== SCREEN) dab(s, box(x0 - 0.5, y - 1.2, x1 + 0.5, y + 1.2), colour);
			draw(s, [[x0, y], [x1, y]], 1);
		}
		loop(s, deck, 1.6);
		for (const [y, inset] of [[50, 12], [53, 10]] as const) {
			for (let x = 1 + inset + 4; x < 91 - inset - 4; x += 6.2) loop(s, box(x, y - 1, x + 4.4, y + 1.2), 0.6);
		}
		loop(s, box(36, 55.2, 56, 57), 0.7);
		shade(s, box(2, 56, 90, 58), -0.9, 2);
	});
	return finish(s, '0 0 92 60', [lid, deck], marks);
}

// The mug is 64 x 60: tea with a bag's tag over the rim, and steam over it.
function mug(): string {
	const s = sheet(5501);
	const cup: P[] = [[8, 20], [46, 20], [44, 56], [40, 59], [14, 59], [10, 56]];
	const handle = ellipse(49, 37, 9, 10, 28);
	const hole = ellipse(49, 37, 4.6, 5.8, 20);
	const tea = ellipse(27, 21, 18, 3.6, 28);
	const tag = roundRect(1, 30, 9, 40, 1);
	const marks = onAccent(s, () => {
		dab(s, handle, MUG);
		loop(s, handle, 1.5);
		loop(s, hole, 1.1);
		dab(s, cup, MUG);
		loop(s, cup, 1.7);
		dab(s, tea, TEA);
		loop(s, tea, 1.1);
		dab(s, tag, YELLOW);
		loop(s, tag, 1);
		shade(s, [[38, 24], [45, 24], [43, 55], [36, 57]], -0.9, 2.2);
	});
	draw(s, [[16, 20.5], [11, 24], [6, 30]], 0.7);
	for (const x of [19, 28, 37]) draw(s, [[x, 15], [x - 2.4, 11], [x + 0.6, 7], [x - 1.8, 2.5]], 1);
	return finish(s, '0 0 64 60', [cup, handle, tag], marks);
}

write('links2-pomo-desk', desk());
write('links2-pomo-tomato', tomato());
write('links2-pomo-laptop', laptop());
write('links2-pomo-mug', mug());
