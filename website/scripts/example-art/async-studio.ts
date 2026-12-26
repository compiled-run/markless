// Hold still, for the Async "the old answer stays" sample: a painter's studio with a hat rack, an easel, the painter with her palette, Mavis on a stool, four hats, the portrait on the easel, a dust sheet, a brush and a speech bubble.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// The studio is 240 x 320 with the floor at y 300. The canvas on the easel is x 66 to 158, y 78 to 202. Mavis's head is centred on (202, 150); the hat rack's pegs are at x 36, 92, 148 and 204 on y 22.
const FLOOR = 300;
const CANVAS = { x0: 66, y0: 78, x1: 158, y1: 202 };
const HEAD: P = [202, 150];
const CREAM = '#f1e3c2';
const SKIN = '#f6d9bd';
const GREY = '#d9d4cb';

// Grey curls round a head, from one temple over the top to the other, in dark ink on grey so they read in both themes.
function curls(s: Sheet, cx: number, cy: number, r: number): string {
	const rings: P[][] = [];
	for (let a = 150; a <= 390; a += 24) {
		if (a > 215 && a < 325) continue;
		const t = (a * Math.PI) / 180;
		rings.push(ellipse(cx + Math.cos(t) * (r + 1), cy + Math.sin(t) * (r + 1), 4.6, 4.2, 10));
	}
	for (let x = -r + 4; x <= r - 4; x += 6.5) rings.push(ellipse(cx + x, cy - r + 2, 3.6, 3.2, 10));
	for (const ring of rings) dab(s, ring, GREY);
	return onAccent(s, () => {
		for (const ring of rings) loop(s, ring, 1);
	});
}

// A face looking out, a little to its right.
function face(s: Sheet, cx: number, cy: number, r: number, cheeks: boolean) {
	dot(s, cx - r * 0.32, cy - r * 0.05, 1.4);
	dot(s, cx + r * 0.38, cy - r * 0.05, 1.4);
	draw(s, [[cx + 1, cy + r * 0.05], [cx - 1, cy + r * 0.32], [cx + 2, cy + r * 0.34]], 1);
	draw(s, arc(cx + 1, cy + r * 0.42, r * 0.32, r * 0.18, 20, 160, 8), 1.2);
	if (cheeks)
		for (const side of [-1, 1]) dab(s, ellipse(cx + side * r * 0.55, cy + r * 0.3, r * 0.2, r * 0.13, 10), PINK);
}

function room(): string {
	const s = sheet(8101);
	const paper: P[][] = [];
	let marks = '';

	// Floorboards, the skirting and a rug under the stool.
	draw(s, [[0, FLOOR], [240, FLOOR + 0.4]], 1.8);
	draw(s, [[0, FLOOR - 7], [240, FLOOR - 6.6]], 0.8);
	for (const y of [308, 316]) draw(s, [[0, y], [240, y + 0.3]], 0.6);
	for (const [x, y] of [[40, 300], [118, 308], [190, 300], [70, 316], [160, 316]] as P[]) draw(s, [[x, y], [x + 0.2, y + 8]], 0.6);
	const rug = ellipse(204, 303, 34, 5, 24);
	dab(s, rug, RED);
	marks += onAccent(s, () => loop(s, rug, 1.1));

	// The hat rack: a rail on the wall with four pegs.
	const rail = roundRect(8, 14, 232, 21, 3);
	dab(s, rail, '#e6c48f');
	marks += onAccent(s, () => {
		loop(s, rail, 1.4);
		for (const x of [12, 228]) dot(s, x, 17.5, 1);
	});
	for (const x of [36, 92, 148, 204]) {
		draw(s, [[x, 21], [x + 0.5, 29]], 2);
		dot(s, x + 0.3, 29.5, 1.6);
	}

	// The easel: a mast, three legs, the ledge, and the canvas with its frame.
	const cx = (CANVAS.x0 + CANVAS.x1) / 2;
	draw(s, [[cx, 62], [cx, CANVAS.y0]], 2.2);
	loop(s, roundRect(cx - 4, 58, cx + 4, 64, 2), 1.1);
	draw(s, [[cx - 6, CANVAS.y1 + 6], [cx - 34, FLOOR]], 2.2);
	draw(s, [[cx + 6, CANVAS.y1 + 6], [cx + 34, FLOOR]], 2.2);
	draw(s, [[cx, CANVAS.y1 + 6], [cx + 1, FLOOR - 10]], 1.6);
	draw(s, [[cx - 22, 262], [cx + 22, 262]], 1.2);
	const ledge = roundRect(CANVAS.x0 - 6, CANVAS.y1, CANVAS.x1 + 6, CANVAS.y1 + 6, 1.5);
	dab(s, ledge, '#e6c48f');
	marks += onAccent(s, () => loop(s, ledge, 1.3));
	const frame = roundRect(CANVAS.x0 - 3, CANVAS.y0 - 3, CANVAS.x1 + 3, CANVAS.y1 + 3, 2);
	paper.push(frame);
	loop(s, frame, 1.8);
	loop(s, roundRect(CANVAS.x0, CANVAS.y0, CANVAS.x1, CANVAS.y1, 1), 0.9);

	// Mavis on her stool, hands in her lap, her crown bare for a hat.
	const seat = ellipse(204, 246, 28, 6, 24);
	const stool: P[] = [[178, 247], [230, 247], [226, 256], [182, 256]];
	dab(s, stool, '#e6c48f');
	draw(s, [[184, 255], [178, FLOOR]], 1.8);
	draw(s, [[224, 255], [230, FLOOR]], 1.8);
	draw(s, [[181, 282], [227, 282]], 1.1);
	const dress: P[] = [[188, 172], [216, 172], [224, 210], [230, 244], [178, 244], [182, 210]];
	const legs: P[][] = [box(191, 256, 199, 290), box(209, 256, 217, 290)];
	dab(s, dress, BLUE);
	for (const leg of legs) dab(s, leg, SKIN);
	const neck = box(197, 162, 207, 173);
	const head = ellipse(HEAD[0], HEAD[1], 17, 19, 30);
	dab(s, neck, SKIN);
	dab(s, head, SKIN);
	const hands = [ellipse(196, 228, 6, 4.5, 12), ellipse(209, 228, 6, 4.5, 12)];
	for (const hand of hands) dab(s, hand, SKIN);
	marks += onAccent(s, () => {
		loop(s, stool, 1.3);
		loop(s, seat, 1.5);
		loop(s, dress, 1.6);
		draw(s, [[194, 172], [202, 182], [210, 172]], 1.1);
		draw(s, [[186, 180], [180, 212], [192, 228]], 1.3);
		draw(s, [[218, 180], [226, 212], [212, 228]], 1.3);
		draw(s, [[180, 236], [204, 240], [228, 236]], 0.8);
		for (const leg of legs) loop(s, leg, 1.3);
		loop(s, neck, 1.1);
		loop(s, head, 1.6);
		face(s, HEAD[0], HEAD[1] + 2, 17, false);
		for (const [x, d] of [[195, -1], [213, 1]] as const) loop(s, roundRect(x - 7 + d * 2, 288, x + 7 + d * 2, 296, 3), 1.3);
	});
	for (const side of [-1, 1]) dab(s, ellipse(HEAD[0] + side * 9, HEAD[1] + 8, 3.4, 2.2, 10), PINK);
	marks += curls(s, HEAD[0], HEAD[1], 17);

	// The painter, left of the easel: hair in a bun, a smock with paint on it, her palette held low and her brush hand at the canvas.
	const smock: P[] = [[22, 142], [42, 142], [50, 168], [54, 296], [8, 296], [12, 168]];
	const painterHead = ellipse(32, 128, 12, 13, 26);
	const palette = ellipse(16, 196, 14, 9, 22);
	dab(s, smock, CREAM);
	dab(s, painterHead, SKIN);
	dab(s, palette, '#e6c48f');
	marks += onAccent(s, () => {
		loop(s, smock, 1.6);
		loop(s, painterHead, 1.5);
		face(s, 33, 129, 12, false);
		draw(s, [[24, 146], [12, 174], [14, 192]], 1.3);
		draw(s, [[40, 146], [54, 160], [62, 164]], 1.3);
		loop(s, ellipse(63, 164, 3, 2.6, 10), 1);
		loop(s, palette, 1.3);
		loop(s, ellipse(22, 193, 2.6, 2.2, 8), 0.8);
		for (const [x, y, c] of [[9, 192, RED], [14, 200, BLUE], [21, 202, GREEN], [6, 199, YELLOW]] as const) {
			const blob = ellipse(x, y, 2.6, 2.1, 10);
			dab(s, blob, c);
			loop(s, blob, 0.7);
		}
		for (const [x, y, c] of [[26, 226, RED], [40, 252, BLUE], [20, 274, GREEN]] as const) dab(s, ellipse(x, y, 3, 2.4, 10), c);
		for (const x of [22, 40]) draw(s, [[x, 296], [x, FLOOR]], 1.4);
	});
	loop(s, ellipse(32, 112, 7, 6, 16), 1.4);
	shade(s, ellipse(32, 112, 6, 5, 12), -0.9, 1.6);
	draw(s, arc(32, 124, 12.5, 8, 190, 350, 12), 1.4);
	return finish(s, '0 0 240 320', paper, marks);
}

// The four hats, 48 x 40 cells with the brim at y 34: a beret, a top hat, a party hat and a tea cosy.
function hats(): string {
	const s = sheet(8301);
	let marks = '';
	const at = (k: number, pts: P[]): P[] => pts.map(([x, y]) => [x + k * 48, y]);

	const beret = at(0, [...arc(24, 30, 19, 11, 180, 360, 20), ...arc(24, 30, 18, 4, 0, 180, 12)]);
	dab(s, beret, RED);
	marks += onAccent(s, () => {
		loop(s, beret, 1.6);
		draw(s, at(0, [[24, 19], [25, 14], [27, 12]]), 1.6);
		draw(s, at(0, arc(24, 31, 14, 3, 20, 160, 10)), 0.8);
	});

	const crown = at(1, [[13, 31], [14, 6], [34, 6], [35, 31]]);
	const brim = at(1, ellipse(24, 32, 21, 4, 24));
	const band = at(1, box(13.5, 23, 34.5, 29));
	dab(s, brim, GREY);
	dab(s, crown, GREY);
	dab(s, band, PINK);
	marks += onAccent(s, () => {
		loop(s, brim, 1.6);
		loop(s, crown, 1.6);
		loop(s, band, 1);
		loop(s, at(1, ellipse(24, 6, 10, 2, 16)), 1);
		shade(s, at(1, [[26, 7], [34, 7], [34.5, 22], [26, 22]]), -0.9, 1.4);
	});

	const cone = at(2, [[24, 2], [37, 33], [11, 33]]);
	dab(s, cone, YELLOW);
	marks += onAccent(s, () => {
		loop(s, cone, 1.5);
		for (const [y, w] of [[13, 5], [22, 9], [30, 12]] as const) {
			const stripe = at(2, [[24 - w, y], [24 + w, y - 3], [24 + w + 1, y], [24 - w - 1, y + 3]]);
			dab(s, stripe, PINK);
			loop(s, stripe, 0.7);
		}
		draw(s, at(2, [[11, 33], [8, 36], [40, 36], [37, 33]]), 0.9);
	});
	const pom = at(2, ellipse(24, 3, 4, 4, 12));
	dab(s, pom, PINK);
	marks += onAccent(s, () => loop(s, pom, 1.1));

	const cosy = at(3, [...arc(24, 34, 20, 26, 180, 360, 24), [44, 35], [4, 35]]);
	dab(s, cosy, GREEN);
	marks += onAccent(s, () => {
		loop(s, cosy, 1.6);
		for (let x = 10; x <= 38; x += 5) draw(s, at(3, [[x, 34], [x + (x - 24) * 0.1, 14 + Math.abs(x - 24) * 0.5]]), 0.6);
		const slit = at(3, arc(39, 32, 3, 8, 180, 360, 8));
		draw(s, slit, 1.1);
	});
	const bobble = at(3, ellipse(24, 7, 5, 4.5, 14));
	dab(s, bobble, CREAM);
	marks += onAccent(s, () => {
		loop(s, bobble, 1.2);
		draw(s, at(3, [[21, 6], [27, 8]]), 0.6);
	});
	return finish(s, '0 0 192 40', [], marks);
}

// The portrait without its hat, 92 x 124 like the canvas: Mavis from the shoulders up on a yellow wall.
function bust(): string {
	const s = sheet(8401);
	const [cx, cy, r] = [46, 58, 19];
	dab(s, box(2, 2, 90, 122), '#fbe9a6');
	const dress: P[] = [[20, 90], [72, 90], [84, 122], [8, 122]];
	const neck = box(40, 72, 52, 92);
	const head = ellipse(cx, cy, r, r * 1.1, 30);
	dab(s, dress, BLUE);
	dab(s, neck, SKIN);
	dab(s, head, SKIN);
	shade(s, [[2, 2], [30, 2], [2, 40]], -0.9, 3);
	const marks = onAccent(s, () => {
		loop(s, dress, 1.5);
		draw(s, [[36, 90], [46, 102], [56, 90]], 1.1);
		loop(s, neck, 1.1);
		loop(s, head, 1.6);
		face(s, cx, cy + 2, r, false);
	});
	for (const side of [-1, 1]) dab(s, ellipse(cx + side * 10, cy + 9, 3.8, 2.4, 10), PINK);
	return finish(s, '0 0 92 124', [], marks + curls(s, cx, cy, r));
}

// The dust sheet thrown over the lower part of the canvas, hanging past the ledge, 112 x 80.
function cloth(): string {
	const s = sheet(8501);
	const drape: P[] = [[2, 34], [30, 22], [64, 18], [96, 10], [110, 14], [108, 52], [112, 76], [86, 70], [60, 78], [34, 72], [6, 78], [4, 50]];
	dab(s, drape, CREAM);
	const marks = onAccent(s, () => {
		loop(s, drape, 1.6);
		for (const [x0, y0, x1, y1] of [[24, 28, 18, 74], [52, 22, 46, 76], [82, 16, 86, 70], [100, 14, 104, 56]] as const) draw(s, [[x0, y0], [(x0 + x1) / 2 + 3, (y0 + y1) / 2], [x1, y1]], 0.9);
		shade(s, [[52, 22], [82, 16], [86, 70], [60, 78]], -0.9, 2.2);
	});
	return finish(s, '0 0 112 80', [], marks);
}

// The brush in the painter's hand, 30 x 30, held at its foot (2, 28) and pointing up and right.
function brush(): string {
	const s = sheet(8601);
	const handle: P[] = [[2, 27], [4, 29], [20, 13], [18, 11]];
	const tip: P[] = [[18, 11], [20, 13], [27, 4], [26, 3]];
	dab(s, handle, '#e6c48f');
	dab(s, tip, RED);
	const marks = onAccent(s, () => {
		loop(s, handle, 1.1);
		loop(s, tip, 1.1);
	});
	return finish(s, '0 0 30 30', [], marks);
}

// The painter's speech bubble, 64 x 46, its tail pointing down to her.
function bubble(): string {
	const s = sheet(8701);
	const shape: P[] = [...arc(32, 20, 30, 18, 110, 430, 36), [26, 46]];
	loop(s, shape, 1.5);
	return finish(s, '0 0 64 46', [shape]);
}

write('as-studio-room', room());
write('as-studio-hats', hats());
write('as-studio-bust', bust());
write('as-studio-sheet', cloth());
write('as-studio-brush', brush());
write('as-studio-bubble', bubble());
