// Bubble wrap on a table: the table with the league sheet and the parcel box, the cat in the box, a bubble whole and popped, and the sand timer.
// Run from website/: node --experimental-strip-types scripts/example-art/api-routes-form-popwrap.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { RED, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const CREAM = '#fbf3e2';
const WOOD = '#d8b583';
const CARD = '#c99a62';
const CARD_IN = '#a97b49';
const TABBY = '#eda55c';
const WRAP = '#e4f1f4';
const GLASS = '#f6fbfc';
const SAND = '#f1cf7a';
const TAPE = '#efe2b0';

let s: Sheet = sheet(1);
let ox = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.2) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.4) => loop(s, at(pts), w);
const hatchIn = (poly: P[], angle = -0.9, gap = 2) => shade(s, at(poly), angle, gap);

function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.4) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

const marks = (draw: () => void) => void (out += part(s, draw));

// ---------------------------------------------------------------------------------------------
// The table, 200 x 290: planks, the league sheet taped top left, the parcel box top right.
{
	s = sheet(61001);
	out = '';
	ox = 0;
	piece(box(-2, -2, 202, 292), WOOD, () => {
		for (const y of [58, 126, 196, 262]) ink([[-2, y], [202, y + 0.6]], 0.8);
		for (const [x, y] of [[40, 30], [150, 92], [70, 160], [160, 230], [30, 276]] as const) ink(arc(x, y, 9, 2.2, 200, 340, 8), 0.6);
	}, 0.1);
	// The league sheet.
	const paper: P[] = [[8, 10], [110, 7], [112, 104], [10, 106]];
	piece(paper, CREAM, () => {
		for (let y = 32; y <= 96; y += 13) ink([[16, y], [104, y - 1.4]], 0.5);
		ink([[22, 14], [22, 102]], 0.5);
	}, 1.4);
	for (const [x, y, r] of [[18, 8, -12], [100, 6, 10]] as const) {
		const t: P[] = [[-9, -3], [9, -3], [9, 3], [-9, 3]].map(([dx, dy]) => {
			const a = (r * Math.PI) / 180;
			return [x + dx * Math.cos(a) - dy * Math.sin(a), y + dx * Math.sin(a) + dy * Math.cos(a)] as P;
		});
		piece(t, TAPE, () => {}, 0.9);
	}
	// The parcel box, flaps open, its inside dark.
	piece([[122, 46], [196, 46], [194, 112], [124, 112]], CARD, () => {
		ink([[124, 70], [194, 70]], 0.6);
		hatchIn([[176, 48], [196, 48], [194, 110], [178, 110]], -0.9, 2);
		for (const [x, y] of [[136, 90], [140, 96]] as const) ink([[x, y], [x + 12, y]], 0.7);
	}, 1.6);
	piece([[124, 40], [194, 40], [196, 48], [122, 48]], CARD_IN, () => {}, 1.4);
	piece([[122, 40], [112, 22], [128, 18], [134, 40]], CARD, () => ink([[118, 28], [128, 26]], 0.5), 1.3);
	piece([[196, 40], [200, 20], [186, 18], [182, 40]], CARD, () => {}, 1.3);
	piece([[150, 98], [178, 98], [178, 108], [150, 108]], '#fffdf6', () => {
		ink([[153, 101], [172, 101]], 0.6);
		ink([[153, 105], [166, 105]], 0.6);
	}, 0.9);
	write('api-popwrap-table', finish(s, '0 0 200 290', [], out));
}

// ---------------------------------------------------------------------------------------------
// The cat in the box, one 80 x 60 cell a pose, its chin on the box's front edge (y 44):
// asleep, watching, jumping at a pop, and pleased with itself.
type Cat = 'asleep' | 'watch' | 'jump' | 'smug';

function cat(pose: Cat) {
	const lift = pose === 'jump' ? -9 : pose === 'watch' ? -3 : 0;
	const cx = 40;
	const cy = 30 + lift;
	const puff = pose === 'jump' ? 2.4 : 0;
	// Ears.
	for (const side of [-1, 1]) {
		const back = pose === 'jump' ? 4 : 0;
		const ear: P[] = [[cx + side * 8, cy - 12], [cx + side * (17 + back), cy - 26 + back], [cx + side * 19, cy - 7]];
		piece(ear, TABBY, () => {
			const inner: P[] = [[cx + side * 11, cy - 12], [cx + side * (16 + back), cy - 21 + back], [cx + side * 17, cy - 10]];
			fill(inner, PINK);
		}, 1.3);
	}
	const head: P[] = ellipse(cx, cy, 21 + puff, 16 + puff, 30).map(([x, y], i) => (puff && i % 3 === 0 ? [x + (x - cx) * 0.12, y + (y - cy) * 0.12] : [x, y]) as P);
	piece(head, TABBY, () => {
		for (const dx of [-6, 0, 6]) ink([[cx + dx, cy - 15], [cx + dx * 0.8, cy - 9]], 0.9);
		for (const side of [-1, 1]) {
			ink([[cx + side * 15, cy + 2], [cx + side * 21, cy]], 0.8);
			ink([[cx + side * 15, cy + 5], [cx + side * 21, cy + 6]], 0.8);
		}
		hatchIn(arc(cx, cy, 21, 16, 320, 410, 10).concat([[cx + 10, cy + 4]]), -0.9, 1.8);
	}, 1.6);
	marks(() => {
		const ey = cy - 1;
		for (const side of [-1, 1]) {
			const ex = cx + side * 8;
			if (pose === 'asleep') ink(arc(ex, ey - 1, 3.4, 2.4, 20, 160, 8), 1.4);
			if (pose === 'smug') {
				ink([[ex - 3.6, ey - 1], [ex + 3.6, ey - 1]], 1.4);
				fill(arc(ex, ey - 0.6, 3.4, 2.6, 0, 180, 8), '#8fbf6a');
				ring(arc(ex, ey - 0.6, 3.4, 2.6, 0, 180, 8), 1);
			}
			if (pose === 'watch' || pose === 'jump') {
				const r = pose === 'jump' ? 5 : 4.2;
				fill(ellipse(ex, ey, r, r * 1.1, 16), '#c8e69a');
				ring(ellipse(ex, ey, r, r * 1.1, 16), 1.1);
				fill(ellipse(ex, ey, pose === 'jump' ? 2.8 : 1.3, r * 0.9, 12), '#2d2a24');
			}
		}
		const nose: P[] = [[cx - 2.4, cy + 4], [cx + 2.4, cy + 4], [cx, cy + 6.4]];
		fill(nose, PINK);
		ring(nose, 0.9);
		if (pose === 'jump') {
			fill(ellipse(cx, cy + 10, 3, 3.4, 12), '#8a3b34');
			ring(ellipse(cx, cy + 10, 3, 3.4, 12), 1);
		} else {
			ink([[cx - 5, cy + 8], [cx - 2.4, cy + 9.6], [cx, cy + 7], [cx + 2.4, cy + 9.6], [cx + 5, cy + 8]], 1);
		}
		if (pose === 'asleep') {
			for (const [x, y, k] of [[66, 12, 1], [72, 4, 1.3]] as const) ink([[x, y], [x + 4 * k, y], [x, y + 4 * k], [x + 4 * k, y + 4 * k]], 0.9);
		}
		if (pose === 'jump') {
			for (const [x, y, dx, dy] of [[12, 12, -5, -4], [10, 22, -6, 0], [68, 12, 5, -4], [70, 22, 6, 0]] as const) ink([[x, y], [x + dx, y + dy]], 1.1);
		}
	});
	// Paws on the box's front edge.
	for (const side of [-1, 1]) {
		const px = cx + side * 13;
		const py = pose === 'jump' ? 40 : 46;
		piece(ellipse(px, py, 7, 4.6, 16), TABBY, () => {
			for (const dx of [-2.4, 0, 2.4]) ink([[px + dx, py + 1.6], [px + dx, py + 4]], 0.7);
		}, 1.3);
	}
}

{
	s = sheet(62001);
	out = '';
	(['asleep', 'watch', 'jump', 'smug'] as const).forEach((pose, index) => {
		ox = index * 80;
		cat(pose);
	});
	ox = 0;
	write('api-popwrap-cat', finish(s, '0 -4 320 60', [], out));
}

// ---------------------------------------------------------------------------------------------
// The sheet of bubble wrap, 176 x 152, under the bubbles: clear plastic with crinkled edges.
{
	s = sheet(63001);
	out = '';
	ox = 0;
	const edge: P[] = [];
	for (let x = 2; x <= 174; x += 6) edge.push([x, 2 + Math.sin(x * 0.7) * 1.2]);
	for (let y = 2; y <= 150; y += 6) edge.push([174 + Math.sin(y * 0.9) * 1.2, y]);
	for (let x = 174; x >= 2; x -= 6) edge.push([x, 150 + Math.sin(x * 1.1) * 1.2]);
	for (let y = 150; y >= 2; y -= 6) edge.push([2 + Math.sin(y * 0.8) * 1.2, y]);
	piece(edge, WRAP, () => {
		for (const [x0, y0, x1, y1] of [[10, 30, 30, 22], [140, 130, 166, 120], [60, 146, 90, 140]] as const) ink([[x0, y0], [x1, y1]], 0.5);
	}, 1.2);
	write('api-popwrap-sheet', finish(s, '0 0 176 152', [], out));
}

// One bubble in a 24 x 24 cell: whole, with its shine; then popped flat and crinkled.
{
	s = sheet(64001);
	out = '';
	ox = 0;
	piece(ellipse(12, 12, 9.6, 9.6, 24), GLASS, () => {
		ink(arc(12, 12, 6.6, 6.6, 200, 260, 6), 1.1);
		hatchIn(arc(12, 12, 9.6, 9.6, 10, 100, 8).concat([[13, 13]]), -0.9, 1.6);
	}, 1.3);
	ox = 24;
	const flat: P[] = Array.from({ length: 16 }, (_, i) => {
		const a = (i / 16) * Math.PI * 2;
		const r = 8.4 + (i % 2 ? -1.4 : 0.6);
		return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r] as P;
	});
	piece(flat, WRAP, () => {
		ink([[7, 9], [11, 13], [9, 16]], 0.8);
		ink([[14, 7], [13, 11], [17, 14]], 0.8);
	}, 1.1);
	ox = 0;
	write('api-popwrap-bubble', finish(s, '0 0 48 24', [], out));
}

// ---------------------------------------------------------------------------------------------
// The sand timer, 24 x 36: the glass and frame, then the top sand and the bottom sand as their own layers.
{
	s = sheet(65001);
	out = '';
	ox = 0;
	piece(box(2, 1, 22, 4), '#b48a5c', () => {}, 1.2);
	piece(box(2, 32, 22, 35), '#b48a5c', () => {}, 1.2);
	const glass: P[] = [[5, 4], [19, 4], [18, 12], [13.4, 18], [18, 24], [19, 32], [5, 32], [6, 24], [10.6, 18], [6, 12]];
	piece(glass, GLASS, () => ink([[8, 8], [8, 12]], 0.7), 1.2);
	write('api-popwrap-glass', finish(s, '0 0 24 36', [], out));

	s = sheet(65101);
	out = '';
	piece([[6.6, 6], [17.4, 6], [16.8, 11.6], [12.4, 17.4], [11.6, 17.4], [7.2, 11.6]], SAND, () => {}, 0.8);
	write('api-popwrap-sand-top', finish(s, '0 0 24 36', [], out));

	s = sheet(65201);
	out = '';
	piece([[6.4, 31], [17.6, 31], [17, 26], [12, 21.6], [7, 26]], SAND, () => {}, 0.8);
	write('api-popwrap-sand-low', finish(s, '0 0 24 36', [], out));
}

// ---------------------------------------------------------------------------------------------
// The shipping label the form is written on, 120 x 70, and the red stamp a refusal comes back on.
{
	s = sheet(66001);
	out = '';
	ox = 0;
	piece(roundRect(2, 2, 118, 68, 4), '#fffdf6', () => {
		ink([[8, 20], [112, 20]], 0.6);
		for (const x of [12, 16, 18, 23, 26, 28, 33]) ink([[x, 60], [x, 66]], x % 2 ? 0.9 : 0.5);
	}, 1.5);
	write('api-popwrap-label', finish(s, '0 0 120 70', [], out));

	s = sheet(66101);
	out = '';
	const stamp = roundRect(3, 3, 117, 45, 6);
	marks(() => {
		fill(stamp, '#fffdf6');
		ring(stamp, 2);
		ring(roundRect(7, 7, 113, 41, 4), 1);
	});
	write('api-popwrap-stamp', finish(s, '0 0 120 48', [], out).replaceAll('#2d2a24', RED));
	void YELLOW;
}
