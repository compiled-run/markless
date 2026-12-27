// The paper jam, for the Async "when loading fails" sample: an office wall with a corkboard of things to print, a desk, a printer with no brand (drawn on its own so it can shake), its jam light, the pages it prints, and a crumpled sheet stuck in its paper path.
import { PINK, YELLOW, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The scene is 240 x 250 with the desk top at y 226. The printer stands at x 84 to 232, y 132 to 226; pages stand up out of its top slot at x 118 to 198, y 26 to 140. The corkboard holds three documents, 60 x 64, at x 8, y 30, 100 and 170.
const DESK = 226;
const CORK = '#e6c48f';
const SHEET = '#fbf6ea';
const PLASTIC = '#d9dbe0';

function scene(): string {
	const s = sheet(5101);
	let marks = '';

	// The corkboard and its frame.
	const board = box(4, 22, 76, 240 - 4);
	dab(s, board, CORK);
	marks += onAccent(s, () => {
		loop(s, board, 1.6);
		loop(s, box(8, 26, 72, 232), 0.9);
		for (const [x, y] of [[20, 70], [52, 130], [30, 200], [60, 60], [16, 150]]) dot(s, x, y, 0.7);
	});

	// The desk top and its front edge.
	draw(s, [[0, DESK], [240, DESK + 0.4]], 1.8);
	draw(s, [[0, DESK + 8], [240, DESK + 8.4]], 1.2);
	shade(s, box(0, DESK + 9, 240, 250), 0.6, 3.2);
	return finish(s, '0 0 240 250', [], marks);
}

// The printer on its own, 160 x 110, drawn at x 80 to 240, y 122 to 232 of the scene: body, top slot, display window, the dark jam light, the paper drawer and the front slot the jams come out of.
function printer(): string {
	const s = sheet(5201);
	const body = roundRect(6, 14, 152, 104, 8);
	const top: P[] = [[14, 14], [144, 14], [136, 6], [22, 6]];
	const drawer = roundRect(20, 82, 138, 98, 3);
	const panel = roundRect(60, 20, 150, 44, 3);
	dab(s, body, PLASTIC);
	dab(s, top, PLASTIC);
	dab(s, panel, '#eef3e6');
	const marks = onAccent(s, () => {
		loop(s, body, 1.9);
		loop(s, top, 1.4);
		draw(s, [[30, 10], [128, 10]], 2.2);
		loop(s, panel, 1.2);
		loop(s, ellipse(70, 54, 3.6, 3.6, 12), 1.1);
		for (const x of [124, 140]) loop(s, roundRect(x - 5, 50, x + 5, 57, 2), 1);
		draw(s, [[24, 66], [136, 66]], 1.6);
		draw(s, [[26, 70], [134, 70]], 0.8);
		loop(s, drawer, 1.3);
		draw(s, [[70, 90], [88, 90]], 1.4);
		shade(s, [[138, 16], [148, 20], [148, 100], [138, 100]], -0.9, 1.8);
		for (const x of [18, 140]) draw(s, [[x, 104], [x, 108]], 1.6);
	});
	return finish(s, '0 0 160 110', [], marks);
}

// The jam light, lit, 24 x 24.
function light(): string {
	const s = sheet(5301);
	const lamp = ellipse(12, 12, 7.5, 7.5, 18);
	dab(s, lamp, '#ff9a3c');
	const marks = onAccent(s, () => loop(s, lamp, 1.2));
	return finish(s, '0 0 24 24', [], marks);
}

// A sheet of paper, w x h at (x, y), with a dog-ear.
function paper(s: Sheet, x: number, y: number, w: number, h: number): P[] {
	return [[x, y], [x + w - 8, y], [x + w, y + 8], [x + w, y + h], [x, y + h]];
}

// The cat hanging from a branch by its front paws, for the poster.
function cat(s: Sheet, cx: number, cy: number) {
	const head = ellipse(cx, cy + 22, 10, 8.5, 20);
	const body: P[] = [[cx - 9, cy + 28], [cx - 10, cy + 46], [cx - 5, cy + 54], [cx + 5, cy + 54], [cx + 10, cy + 46], [cx + 9, cy + 28]];
	dab(s, body, YELLOW);
	dab(s, head, YELLOW);
	draw(s, [[cx - 32, cy - 1], [cx, cy + 1], [cx + 32, cy - 2]], 2);
	draw(s, [[cx + 16, cy], [cx + 22, cy - 8]], 1.2);
	for (const side of [-1, 1]) {
		draw(s, [[cx + side * 8, cy + 30], [cx + side * 14, cy + 20], [cx + side * 12, cy + 3]], 1.4);
		loop(s, ellipse(cx + side * 12, cy + 2, 3, 2.4, 10), 1);
	}
	loop(s, body, 1.3);
	loop(s, head, 1.4);
	for (const side of [-1, 1]) {
		draw(s, [[cx + side * 9, cy + 18], [cx + side * 9, cy + 10], [cx + side * 3, cy + 15]], 1.2);
		loop(s, ellipse(cx + side * 4, cy + 21, 2.2, 2.6, 10), 0.9);
		dot(s, cx + side * 4, cy + 21.6, 1);
		draw(s, [[cx + side * 5, cy + 25], [cx + side * 15, cy + 24]], 0.6);
	}
	draw(s, [[cx - 2, cy + 25], [cx, cy + 27], [cx + 2, cy + 25]], 0.9);
	draw(s, [[cx + 4, cy + 52], [cx + 14, cy + 56], [cx + 16, cy + 48]], 1.2);
	for (const side of [-1, 1]) draw(s, [[cx + side * 4, cy + 54], [cx + side * 5, cy + 58]], 1.2);
}

// One printed page, 80 x 110: the poster, a boarding pass, a birthday card, the report. The top 22 is left blank for the printed title.
function page(s: Sheet, ox: number, k: number): string {
	const sheetOf = paper(s, ox + 1, 1, 78, 108);
	dab(s, sheetOf, SHEET);
	return onAccent(s, () => {
		loop(s, sheetOf, 1.3);
		draw(s, [[ox + 71, 1], [ox + 71, 9], [ox + 79, 9]], 0.9);
		if (k === 0) cat(s, ox + 40, 34);
		if (k === 1) {
			const band = box(ox + 8, 28, ox + 72, 40);
			dab(s, band, BLUE);
			loop(s, band, 1);
			draw(s, [[ox + 32, 34], [ox + 48, 34]], 1.2);
			draw(s, [[ox + 44, 30], [ox + 48, 34], [ox + 44, 38]], 1.2);
			for (const y of [50, 58, 66]) draw(s, [[ox + 10, y], [ox + 40, y]], 0.9);
			loop(s, box(ox + 50, 48, ox + 70, 68), 1);
			for (let x = 10; x < 70; x += 3) draw(s, [[ox + x, 80], [ox + x, 96]], x % 9 === 1 ? 1.4 : 0.6);
		}
		if (k === 2) {
			const cake: P[] = [[ox + 22, 70], [ox + 58, 70], [ox + 58, 96], [ox + 22, 96]];
			dab(s, cake, PINK);
			loop(s, cake, 1.3);
			draw(s, [[ox + 22, 80], [ox + 30, 84], [ox + 40, 79], [ox + 50, 84], [ox + 58, 80]], 1);
			for (const x of [30, 40, 50]) {
				draw(s, [[ox + x, 70], [ox + x, 60]], 1.3);
				loop(s, ellipse(ox + x, 56, 1.8, 3, 8), 0.9);
			}
			for (const [x, y, c] of [[16, 40, YELLOW], [64, 36, GREEN]] as const) {
				const balloon = ellipse(ox + x, y, 7, 9, 14);
				dab(s, balloon, c);
				loop(s, balloon, 1.1);
				draw(s, [[ox + x, y + 9], [ox + x + 2, y + 18], [ox + x - 1, y + 26]], 0.7);
			}
		}
		if (k === 3) {
			for (const [i, h, c] of [[0, 24, RED], [1, 36, YELLOW], [2, 18, BLUE], [3, 44, GREEN]] as const) {
				const bar = box(ox + 14 + i * 14, 76 - h, ox + 24 + i * 14, 76);
				dab(s, bar, c);
				loop(s, bar, 1);
			}
			draw(s, [[ox + 10, 77], [ox + 70, 77]], 1.2);
			for (const y of [86, 92, 98]) draw(s, [[ox + 10, y], [ox + 66 - (y % 7) * 3, y]], 0.8);
		}
	});
}

function pages(): string {
	const s = sheet(5401);
	const marks = [0, 1, 2, 3].map((k) => page(s, k * 80, k)).join('');
	return finish(s, '0 0 320 110', [], marks);
}

// The documents on the corkboard, 60 x 64 each, pinned at the top: a boarding pass, a birthday card, the 40-page report.
function docs(): string {
	const s = sheet(5501);
	let marks = '';
	for (let k = 0; k < 3; k++) {
		const ox = k * 60;
		if (k === 2)
			for (const d of [6, 3]) {
				const under = box(ox + 8 + d, 8 + d, ox + 54 + d, 58 + d);
				dab(s, under, SHEET);
				marks += onAccent(s, () => loop(s, under, 1));
			}
		const front = k === 1 ? box(ox + 6, 10, ox + 54, 56) : box(ox + 8, 8, ox + 54, 58);
		dab(s, front, k === 1 ? PINK : SHEET);
		marks += onAccent(s, () => {
			loop(s, front, 1.4);
			if (k === 0) {
				const band = box(ox + 10, 14, ox + 52, 22);
				dab(s, band, BLUE);
				loop(s, band, 0.9);
				for (const y of [30, 36, 42]) draw(s, [[ox + 12, y], [ox + 34, y]], 0.8);
				for (let x = 12; x < 52; x += 3) draw(s, [[ox + x, 48], [ox + x, 55]], x % 9 === 3 ? 1.2 : 0.5);
			}
			if (k === 1) {
				draw(s, [[ox + 30, 10], [ox + 30, 56]], 0.8);
				const cake: P[] = [[ox + 36, 36], [ox + 50, 36], [ox + 50, 48], [ox + 36, 48]];
				loop(s, cake, 1.1);
				draw(s, [[ox + 43, 36], [ox + 43, 30]], 1.1);
				loop(s, ellipse(ox + 43, 28, 1.4, 2.2, 8), 0.8);
				for (const y of [22, 28, 34]) draw(s, [[ox + 10, y], [ox + 26, y]], 0.7);
			}
			if (k === 2) {
				for (const [i, h] of [[0, 10], [1, 16], [2, 7], [3, 20]] as const) loop(s, box(ox + 14 + i * 9, 40 - h, ox + 20 + i * 9, 40), 0.9);
				for (const y of [46, 51]) draw(s, [[ox + 12, y], [ox + 48, y]], 0.7);
				draw(s, [[ox + 12, 14], [ox + 40, 14]], 1.1);
			}
		});
		const pin = ellipse(ox + 31, 9, 3.2, 3.2, 10);
		dab(s, pin, RED);
		marks += onAccent(s, () => loop(s, pin, 1));
	}
	return finish(s, '0 0 180 64', [], marks);
}

// The crumpled sheet stuck in the front slot, 80 x 44.
function crumpled(): string {
	const s = sheet(5601);
	const wad: P[] = [[8, 6], [22, 2], [30, 9], [44, 1], [56, 8], [72, 4], [76, 18], [70, 26], [74, 38], [58, 42], [46, 36], [34, 43], [20, 37], [6, 40], [10, 26], [3, 16]];
	dab(s, wad, SHEET);
	const marks = onAccent(s, () => {
		loop(s, wad, 1.5);
		for (const fold of [[[22, 2], [26, 18], [18, 30]], [[44, 1], [40, 16], [48, 28], [46, 36]], [[56, 8], [62, 20], [70, 26]], [[10, 26], [24, 22], [34, 30]], [[26, 18], [40, 16]]] as P[][]) draw(s, fold, 0.8);
		shade(s, [[26, 18], [40, 16], [48, 28], [34, 30]], -0.9, 1.6);
		shade(s, [[56, 8], [62, 20], [70, 26], [76, 18], [72, 4]], 0.6, 1.8);
	});
	return finish(s, '0 0 80 44', [], marks);
}

write('as-printer-scene', scene());
write('as-printer-printer', printer());
write('as-printer-light', light());
write('as-printer-pages', pages());
write('as-printer-docs', docs());
write('as-printer-crumpled', crumpled());
