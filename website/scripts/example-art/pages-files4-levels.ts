// A side-scrolling game for "Add a page by adding a file": level 1 with its exit door, a brand-new level, the void and the hero.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-files4-levels.ts
import { BLUE, GREEN, YELLOW, box, dab, dot, draw, ellipse, finish, loop, part, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';

const DIRT = '#d9a877';
const STONE = '#cfc6b5';

function ground(s: Sheet, x0: number, x1: number, top: number, grass: string) {
	const body = box(x0, top, x1, 100);
	dab(s, body, DIRT);
	dab(s, box(x0, top, x1, top + 4), grass);
	loop(s, body, 1.3);
	draw(s, [[x0, top + 4], [x1, top + 4]], 0.8);
	for (let x = x0 + 10; x < x1; x += 12) draw(s, [[x, top + 4], [x, 100]], 0.5);
	for (let y = top + 12; y < 100; y += 8) draw(s, [[x0, y], [x1, y]], 0.5);
}

function platform(s: Sheet, x: number, y: number, w: number) {
	const top = box(x, y, x + w, y + 6);
	dab(s, top, STONE);
	loop(s, top, 1.1);
	for (let i = x + 8; i < x + w; i += 8) draw(s, [[i, y], [i, y + 6]], 0.6);
}

function coin(s: Sheet, x: number, y: number) {
	dab(s, ellipse(x, y, 3, 3.6, 12), YELLOW);
	loop(s, ellipse(x, y, 3, 3.6, 12), 0.8);
	draw(s, [[x, y - 1.8], [x, y + 1.8]], 0.6);
}

// Level 1, 200 x 100: blue sky, hills, platforms and coins, and the exit door frame at x 170 to 190 on the ground at y 84.
{
	const s = sheet(42001);
	const ink = part(s, () => {
		dab(s, box(0, 0, 200, 84), '#cfe3ef');
		for (const [cx, rx] of [[40, 50], [120, 40]] as const) {
			const hill: P[] = Array.from({ length: 17 }, (_, i) => [cx - rx + (i * rx) / 8, 84 - Math.sin((i / 16) * Math.PI) * 26] as P);
			dab(s, hill, '#b9d8a7');
			draw(s, hill, 0.8);
		}
		for (const [x, y] of [[30, 18], [140, 12]] as const) loop(s, [[x, y], [x + 8, y - 5], [x + 18, y - 4], [x + 24, y], [x + 20, y + 4], [x + 2, y + 4]], 0.8);
		ground(s, 0, 200, 84, GREEN);
		platform(s, 52, 58, 32);
		platform(s, 104, 42, 32);
		for (const [x, y] of [[60, 50], [68, 50], [76, 50], [112, 34], [120, 34], [128, 34]] as const) coin(s, x, y);
		const frame = box(168, 52, 192, 84);
		dab(s, frame, STONE);
		loop(s, frame, 1.4);
		for (const y of [60, 68, 76]) draw(s, [[168, y], [192, y]], 0.5);
	});
	save('pages-files4-levels-one', finish(s, '0 0 200 100', [], ink));
}

// The exit door, 16 x 26: planks under an arch, a star over it.
{
	const s = sheet(42101);
	const ink = part(s, () => {
		const door: P[] = [[1, 26], [1, 8], [3, 3], [8, 1], [13, 3], [15, 8], [15, 26]];
		dab(s, door, '#a8703f');
		loop(s, door, 1.2);
		for (const x of [5.5, 10.5]) draw(s, [[x, 2.5], [x, 26]], 0.6);
		dot(s, 12.5, 15, 0.9);
	});
	save('pages-files4-levels-door', finish(s, '0 0 16 26', [], ink));
}

// A brand-new level, 200 x 100: an empty dusk sky, plain ground, one flag waiting at the far end.
{
	const s = sheet(42201);
	const ink = part(s, () => {
		dab(s, box(0, 0, 200, 84), '#e6d3ec');
		dab(s, ellipse(160, 26, 10, 10, 20), YELLOW);
		loop(s, ellipse(160, 26, 10, 10, 20), 0.9);
		ground(s, 0, 200, 84, '#c9b2d6');
		draw(s, [[182, 84], [182, 50]], 1.3);
		const flag: P[] = [[182, 50], [196, 55], [182, 60]];
		dab(s, flag, BLUE);
		loop(s, flag, 1);
		platform(s, 70, 60, 24);
	});
	save('pages-files4-levels-new', finish(s, '0 0 200 100', [], ink));
}

// The void, 200 x 100: the ground breaks off both sides of a black pit.
{
	const s = sheet(42301);
	const pit = box(0, 0, 200, 100);
	const ink = part(s, () => {
		ground(s, 0, 30, 84, GREEN);
		ground(s, 176, 200, 84, GREEN);
		for (const [x, y] of [[60, 70], [120, 40], [150, 80], [90, 20]] as const) loop(s, box(x, y, x + 5, y + 5), 0.7);
	});
	save('pages-files4-levels-void', finish(s, '0 0 200 100', [], ink, [pit]));
}

// The hero, 80 x 104 (shown 20 x 26): a round head in a cap, a scarf, boots.
{
	const s = sheet(42401);
	const ink = part(s, () => {
		const body: P[] = [[22, 56], [58, 56], [62, 88], [18, 88]];
		dab(s, body, BLUE);
		loop(s, body, 2.6);
		const head = ellipse(40, 36, 20, 20, 32);
		dab(s, head, '#f3d2b3');
		loop(s, head, 2.8);
		const cap: P[] = [[20, 30], [22, 16], [36, 10], [52, 13], [60, 28], [74, 30], [74, 34], [20, 34]];
		dab(s, cap, '#e07a6a');
		loop(s, cap, 2.4);
		dot(s, 48, 42, 2.6);
		const scarf: P[] = [[20, 56], [60, 56], [60, 62], [28, 62], [16, 76], [10, 72], [20, 62]];
		dab(s, scarf, YELLOW);
		loop(s, scarf, 2);
		for (const x of [22, 44]) {
			const boot = box(x, 88, x + 16, 102);
			dab(s, boot, '#8a6a4a');
			loop(s, boot, 2.2);
		}
		shade(s, box(44, 64, 58, 86), -0.9, 5);
	});
	save('pages-files4-levels-hero', finish(s, '0 0 80 104', [], ink));
}
