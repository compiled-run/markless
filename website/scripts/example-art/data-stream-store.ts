// The Lanternbox game store for the Page data "slow data" round: four game covers (60 x 80 each: Moss Knight, Turnip Rally, Lighthouse 9, Crumb Thief), the shopping bag empty and full (40 x 40 each), and the shop's lantern sign (60 x 24).
// Run from website/: node --experimental-strip-types scripts/example-art/data-stream-store.ts
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet } from './kit.ts';
import { write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish, frames, part } from './shared-kit.ts';

const MOSS = '#a9cf8a';
const NIGHT = '#8fa6cf';
const ORANGE = '#f2a65a';
const CREAM = '#f6efdf';
const PINK = '#f7a8c4';
const BROWN = '#c99a6a';

function knight(s: Sheet, x: number) {
	dab(s, box(x + 2, 2, x + 58, 78), MOSS);
	for (const [tx, h] of [[x + 10, 40], [x + 48, 46], [x + 30, 30]] as const) {
		const tree: P[] = [[tx, 62], [tx - 9, 62], [tx, 62 - h], [tx + 9, 62]];
		dab(s, tree, GREEN);
		loop(s, tree, 0.9);
	}
	draw(s, [[x + 2, 62], [x + 58, 61]], 1);
	shade(s, box(x + 2, 62, x + 58, 78), -0.5, 2.4);
	const body: P[] = [[x + 24, 62], [x + 24, 48], [x + 36, 48], [x + 36, 62]];
	dab(s, body, '#cfd6de');
	loop(s, body, 1.1);
	loop(s, ellipse(x + 30, 42, 7, 7, 18), 1.2);
	dab(s, ellipse(x + 30, 42, 6.4, 6.4, 14), '#cfd6de');
	draw(s, [[x + 25, 42], [x + 35, 42]], 1);
	const moss: P[] = [[x + 23, 37], [x + 27, 33], [x + 33, 34], [x + 37, 38], [x + 30, 36]];
	dab(s, moss, GREEN);
	loop(s, moss, 0.8);
	draw(s, [[x + 38, 60], [x + 44, 40]], 1.4);
	draw(s, [[x + 40, 46], [x + 46, 48]], 1.1);
	for (const [fx, fy] of [[x + 12, 70], [x + 46, 72], [x + 20, 74]] as P[]) loop(s, ellipse(fx, fy, 1.6, 1.2, 8), 0.6);
}

function rally(s: Sheet, x: number) {
	dab(s, box(x + 2, 2, x + 58, 78), YELLOW);
	draw(s, [[x + 2, 58], [x + 58, 52]], 1);
	draw(s, [[x + 2, 70], [x + 58, 64]], 1);
	for (let k = 0; k < 5; k++) draw(s, [[x + 6 + k * 11, 64 - k], [x + 11 + k * 11, 63 - k]], 1.2);
	for (const [cx, cy, c] of [[x + 20, 58, ORANGE], [x + 42, 50, PINK]] as const) {
		const kart = roundRect(cx - 10, cy - 6, cx + 10, cy + 2, 2);
		dab(s, kart, c);
		loop(s, kart, 1.1);
		for (const wx of [cx - 6, cx + 6]) {
			loop(s, ellipse(wx, cy + 3, 3, 3, 12), 1.1);
			dot(s, wx, cy + 3, 0.8);
		}
		const turnip: P[] = [...arc(cx, cy - 11, 6, 6, 0, 360, 16)];
		dab(s, turnip, '#f1e3f0');
		loop(s, turnip, 1);
		draw(s, [[cx, cy - 17], [cx - 4, cy - 26]], 1.2);
		draw(s, [[cx, cy - 17], [cx + 3, cy - 27]], 1.2);
		draw(s, [[cx, cy - 17], [cx + 7, cy - 23]], 1.2);
		dot(s, cx - 2, cy - 12, 0.9);
		dot(s, cx + 2, cy - 12, 0.9);
		draw(s, [[cx - 14, cy - 2], [cx - 22, cy - 4]], 0.8);
		draw(s, [[cx - 14, cy + 1], [cx - 24, cy + 1]], 0.8);
	}
	const flag: P[] = [[x + 46, 8], [x + 56, 8], [x + 56, 16], [x + 46, 16]];
	loop(s, flag, 0.9);
	for (let k = 0; k < 4; k++) dab(s, box(x + 46 + (k % 2) * 5, 8 + Math.floor(k / 2) * 4, x + 51 + (k % 2) * 5, 12 + Math.floor(k / 2) * 4), k % 3 ? CREAM : '#2d2a24');
	draw(s, [[x + 46, 8], [x + 46, 30]], 1);
}

function lighthouse(s: Sheet, x: number) {
	dab(s, box(x + 2, 2, x + 58, 78), NIGHT);
	for (const [sx, sy] of [[x + 10, 10], [x + 22, 6], [x + 50, 12], [x + 40, 22], [x + 8, 26]] as P[]) dot(s, sx, sy, 0.8);
	const beam: P[] = [[x + 34, 24], [x + 2, 14], [x + 2, 30]];
	dab(s, beam, YELLOW);
	const cliff: P[] = [[x + 2, 78], [x + 2, 60], [x + 20, 56], [x + 42, 58], [x + 58, 66], [x + 58, 78]];
	dab(s, cliff, BROWN);
	loop(s, cliff, 1.1);
	shade(s, cliff, -0.8, 2.6);
	const tower: P[] = [[x + 28, 58], [x + 30, 28], [x + 38, 28], [x + 40, 58]];
	dab(s, tower, CREAM);
	loop(s, tower, 1.2);
	for (const y of [36, 46]) dab(s, box(x + 29, y, x + 39, y + 4), '#e07a6a');
	const lamp = box(x + 29, 20, x + 39, 28);
	dab(s, lamp, YELLOW);
	loop(s, lamp, 1.1);
	draw(s, [[x + 28, 20], [x + 34, 14], [x + 40, 20]], 1.1);
	const ufo = roundRect(x + 40, 34, x + 54, 38, 2);
	dab(s, ufo, GREEN);
	loop(s, ufo, 0.9);
	loop(s, arc(x + 47, 34, 4, 3, 180, 360, 10), 0.9);
	draw(s, [[x + 2, 70], [x + 10, 69], [x + 18, 71]], 0.7);
}

function thief(s: Sheet, x: number) {
	dab(s, box(x + 2, 2, x + 58, 78), PINK);
	draw(s, [[x + 2, 60], [x + 58, 60]], 1.1);
	shade(s, box(x + 2, 60, x + 58, 78), 0.6, 3);
	const cookie: P[] = [...arc(x + 38, 48, 11, 11, 0, 300, 18), [x + 46, 42], [x + 44, 46], [x + 48, 46]];
	dab(s, cookie, '#e6c08a');
	loop(s, cookie, 1.2);
	for (const [cx, cy] of [[x + 34, 44], [x + 40, 52], [x + 32, 52], [x + 42, 44]] as P[]) dot(s, cx, cy, 1.1);
	const mouse: P[] = [[x + 8, 60], [x + 10, 50], [x + 18, 46], [x + 24, 50], [x + 26, 60]];
	dab(s, mouse, '#d4cfd8');
	loop(s, mouse, 1.1);
	loop(s, ellipse(x + 13, 45, 3.5, 3.5, 12), 1);
	loop(s, ellipse(x + 21, 45, 3.5, 3.5, 12), 1);
	dot(s, x + 16, 52, 0.9);
	dot(s, x + 20, 52, 0.9);
	const mask = box(x + 13, 50, x + 23, 53);
	dab(s, mask, '#3b3a44');
	draw(s, [[x + 26, 58], [x + 30, 54], [x + 28, 50]], 1);
	draw(s, [[x + 8, 58], [x + 2, 54]], 1);
	for (const [sx, sy] of [[x + 50, 20], [x + 20, 16], [x + 40, 10]] as P[]) {
		draw(s, [[sx - 2, sy], [sx + 2, sy]], 0.8);
		draw(s, [[sx, sy - 2], [sx, sy + 2]], 0.8);
	}
}

const covers = frames(
	43101,
	60,
	80,
	4,
	(s, x, i) =>
		part(s, () => {
			[knight, rally, lighthouse, thief][i]!(s, x);
			loop(s, roundRect(x + 2, 2, x + 58, 78, 2), 1.6);
		}),
);

const bags = frames(43201, 40, 40, 2, (s, x, i) =>
	part(s, () => {
		if (i === 1) {
			const box1 = box(x + 12, 4, x + 24, 18);
			dab(s, box1, NIGHT);
			loop(s, box1, 1);
			const box2: P[] = [[x + 20, 6], [x + 30, 4], [x + 32, 18], [x + 22, 20]];
			dab(s, box2, MOSS);
			loop(s, box2, 1);
		}
		const bag: P[] = [[x + 6, 14], [x + 34, 14], [x + 36, 37], [x + 4, 37]];
		dab(s, bag, BROWN);
		loop(s, bag, 1.4);
		draw(s, arc(x + 20, 14, 7, 8, 180, 360, 12), 1.3);
		shade(s, [[x + 24, 16], [x + 34, 16], [x + 35, 36], [x + 26, 36]], -0.8, 2.4);
		draw(s, [[x + 12, 26], [x + 28, 26]], 0.7);
		draw(s, [[x + 20, 22], [x + 20, 30]], 0.7);
	}),
);

const sign = sheet(43301);
const signMarks = part(sign, () => {
	const lantern = roundRect(4, 4, 16, 20, 3);
	dab(sign, lantern, ORANGE);
	loop(sign, lantern, 1.1);
	draw(sign, [[10, 4], [10, 1]], 0.9);
	draw(sign, [[4, 12], [16, 12]], 0.6);
	dab(sign, ellipse(10, 12, 2.5, 3.5, 10), YELLOW);
});

write('data-stream-covers', covers);
write('data-stream-bag', bags);
write('data-stream-lantern', finish(sign, '0 0 20 24', [], signMarks));

