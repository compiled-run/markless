// Taller frames for the "One file can answer many addresses" playgrounds, so each scene fills a half-width result pane; the figure round keeps the 200 x 120 ones.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-many2-tall.ts
import { GREEN, RED, YELLOW, arc, box, dab, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';

const STEEL = '#c9ccd1';
const SHIRT = '#9cc3e4';
const MEAT = '#9a6a4b';
const ONION = '#f4eee4';

// The select screen, 200 x 160: a frame, taller slot outlines, the stage and its floor.
{
	const s = sheet(16201);
	const frame = roundRect(2, 2, 198, 158, 6);
	loop(s, frame, 1.8);
	const stage = roundRect(104, 8, 194, 152, 4);
	const ink = part(s, () => {
		dab(s, stage, '#f3dfb8');
		loop(s, stage, 1.3);
		dab(s, box(104, 132, 194, 152), '#e9c98e');
		draw(s, [[104, 132], [194, 132]], 0.9);
	});
	for (let column = 0; column < 4; column++)
		for (let row = 0; row < 2; row++) {
			const x = 8 + column * 24;
			const y = 34 + row * 60;
			loop(s, roundRect(x, y, x + 22, y + 56, 2), 1);
		}
	save('pages-many2-select-screen-tall', finish(s, '0 0 200 160', [], ink));
}

// The heat press bench, 200 x 150: the hinge bar and a taller plate, the order pad, three folded shirts.
{
	const s = sheet(17001);
	const bench = box(0, 0, 200, 150);
	dab(s, bench, '#e3c79f');
	const ink = part(s, () => {
		for (const [x0, x1, y] of [[110, 116, 40], [110, 116, 96], [120, 190, 66], [196, 200, 30], [0, 6, 80], [114, 150, 146]] as const) draw(s, [[x0, y], [x1, y + 0.4]], 0.4);
		const plate = roundRect(8, 22, 108, 144, 4);
		dab(s, plate, STEEL);
		loop(s, plate, 1.6);
		const hinge = roundRect(10, 8, 106, 20, 3);
		dab(s, hinge, '#9aa0a8');
		loop(s, hinge, 1.3);
		for (const x of [24, 92]) loop(s, ellipse(x, 14, 3, 3, 12), 0.9);
		const pad = box(118, 10, 194, 60);
		dab(s, pad, '#fbf6ea');
		loop(s, pad, 1.2);
		for (const x of [128, 144, 160, 176, 188]) loop(s, ellipse(x, 10, 1.6, 1.6, 8), 0.6);
		for (const [y, colour] of [[74, RED], [98, YELLOW], [122, SHIRT]] as const) {
			const folded = roundRect(126, y, 188, y + 18, 3);
			dab(s, folded, colour);
			loop(s, folded, 1.1);
			draw(s, arc(157, y + 2, 8, 3, 10, 170, 8), 0.8);
		}
	});
	save('pages-many2-press-bench-tall', finish(s, '0 0 200 150', [], ink));
}

// The press lid for the taller plate, 100 x 124: ribs, and the red handle at its front edge.
{
	const s = sheet(17051);
	const lid = roundRect(2, 2, 98, 112, 5);
	const ink = part(s, () => {
		dab(s, lid, '#a3a8b0');
		loop(s, lid, 1.7);
		draw(s, [[50, 6], [50, 108]], 0.8);
		draw(s, [[6, 57], [94, 57]], 0.8);
		shade(s, roundRect(62, 64, 94, 108, 3), -0.9, 2.2);
		const handle = roundRect(32, 110, 68, 122, 4);
		dab(s, handle, RED);
		loop(s, handle, 1.3);
	});
	save('pages-many2-press-lid-tall', finish(s, '0 0 100 124', [lid], ink));
}

// The prize stall, 200 x 150: the awning, the post under a bigger wheel, the counter and a taller prize board.
{
	const s = sheet(19101);
	const ink = part(s, () => {
		const awning: P[] = [[2, 2], [198, 2], [198, 14], [2, 14]];
		dab(s, awning, '#f2b8c6');
		loop(s, awning, 1.4);
		for (let x = 14; x < 198; x += 24) {
			const stripe = box(x, 2.5, x + 12, 13.5);
			dab(s, stripe, '#fbf6ea');
		}
		for (let x = 2; x < 198; x += 12) draw(s, arc(x + 6, 14, 6, 4, 0, 180, 8), 1);
		const post = box(52, 110, 60, 138);
		dab(s, post, '#c9a27a');
		loop(s, post, 1.2);
		const counter = box(0, 136, 200, 150);
		dab(s, counter, '#d9b68a');
		loop(s, counter, 1.3);
		const board = roundRect(112, 24, 196, 132, 4);
		dab(s, board, '#fbf6ea');
		loop(s, board, 1.3);
	});
	draw(s, [[2, 14], [2, 136]], 1.2);
	draw(s, [[198, 14], [198, 136]], 1.2);
	save('pages-many2-wheel-stall-tall', finish(s, '0 0 200 150', [], ink));
}

// The burger counter, 200 x 200: a taller tiled wall, the counter at y 180, the plate, the menu board and five bigger trays.
{
	const s = sheet(18301);
	for (let y = 10; y < 180; y += 12) draw(s, [[0, y], [114, y + 0.3]], 0.35);
	const counter = box(0, 180, 200, 200);
	const ink = part(s, () => {
		dab(s, counter, '#d9b68a');
		loop(s, counter, 1.3);
		const plate = ellipse(56, 184, 46, 5, 30);
		dab(s, plate, '#f4f1ea');
		loop(s, plate, 1.2);
		const board = roundRect(120, 4, 196, 38, 3);
		dab(s, board, '#3f4a43');
		loop(s, board, 1.4);
		const trays: [number, number, string][] = [[122, 52, MEAT], [160, 52, YELLOW], [122, 96, GREEN], [160, 96, RED], [122, 140, ONION]];
		for (const [x, y, food] of trays) {
			const tray = roundRect(x, y, x + 34, y + 22, 2);
			dab(s, tray, '#dcdfe3');
			loop(s, tray, 1.1);
			for (const dx of [6, 14, 22]) {
				const bit = ellipse(x + dx + 3, y + 11, 5, 3, 12);
				dab(s, bit, food);
				loop(s, bit, 0.7);
			}
		}
	});
	save('pages-many2-burger-counter-tall', finish(s, '0 0 200 200', [], ink));
}
