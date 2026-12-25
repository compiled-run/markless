// A note for the tooth fairy, drawn 200 x 190 and shown from x 36: the bedroom at night and in the morning, the pillow, the four things on the bedside table, the tiny note, the coins.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-r6-toothnote.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { RED, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const CREAM = '#fbf3e2';
const PAPER = '#fffdf6';
const WOOD = '#d8b583';
const WOOD_DARK = '#c49a63';
const BLANKET = '#a9c8e8';
const CURTAIN = '#c7dcc0';
const PEBBLE = '#bdb7ac';
const BUTTON = '#ef9a86';
const GOLD = '#f1c94a';

/** The room is drawn 200 wide; the picture shows x 36 to 200, the foot of the bed cut off. */
const VIEW = '36 0 164 190';
const THINGS = ['tooth', 'pebble', 'button', 'popcorn'] as const;
type Thing = (typeof THINGS)[number];
/** Each thing's cell on the table top: 18 wide, its foot on y 120. */
const cellX = (index: number) => 124 + index * 18;
const TABLE_TOP = 120;

let s: Sheet = sheet(1);
let ox = 0;
let oy = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y + oy] as P);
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

const marks = (drawn: () => void) => void (out += part(s, drawn));

function begin(seed: number) {
	s = sheet(seed);
	out = '';
	ox = 0;
	oy = 0;
}

// ---------------------------------------------------------------------------------------------
// The room: window, bed without its pillow, bedside table without its things, the pad on the wall.

function windowFrame(morning: boolean) {
	ox = 22;
	// Glass first, then the sky in it.
	piece(box(22, 14, 82, 68), morning ? '#e3f1fb' : '#3d4a6b', () => {
		if (morning) {
			fill(ellipse(66, 30, 9, 9, 24), YELLOW);
			ring(ellipse(66, 30, 9, 9, 24), 1.2);
			for (let k = 0; k < 8; k++) {
				const a = (k / 8) * Math.PI * 2;
				ink([[66 + Math.cos(a) * 12, 30 + Math.sin(a) * 12], [66 + Math.cos(a) * 16, 30 + Math.sin(a) * 16]], 1);
			}
			ink(arc(40, 52, 7, 3, 180, 360, 8), 0.8);
			ink(arc(48, 50, 5, 2.4, 180, 360, 8), 0.8);
		}
	}, 1.2);
	if (!morning) {
		const moon = arc(64, 30, 9, 9, 70, 290, 18).concat(arc(68.5, 28.6, 7.6, 7.6, 250, 110, 14));
		piece(moon, YELLOW, () => {}, 1.1);
		for (const [x, y, r] of [[34, 24, 2.2], [44, 44, 1.6], [74, 56, 1.8], [30, 58, 1.4]] as const) {
			piece([[x, y - r * 2], [x + r * 0.6, y - r * 0.6], [x + r * 2, y], [x + r * 0.6, y + r * 0.6], [x, y + r * 2], [x - r * 0.6, y + r * 0.6], [x - r * 2, y], [x - r * 0.6, y - r * 0.6]], '#fff3b8', () => {}, 0.7);
		}
	}
	// The frame and its cross.
	piece([[19, 11], [85, 11], [85, 14], [19, 14]], PAPER, () => {}, 1.1);
	piece([[19, 68], [85, 68], [85, 72], [19, 72]], PAPER, () => {}, 1.1);
	piece([[19, 14], [22, 14], [22, 68], [19, 68]], PAPER, () => {}, 1);
	piece([[82, 14], [85, 14], [85, 68], [82, 68]], PAPER, () => {}, 1);
	piece([[50.6, 14], [53.4, 14], [53.4, 68], [50.6, 68]], PAPER, () => {}, 0.9);
	piece([[22, 39.6], [82, 39.6], [82, 42.4], [22, 42.4]], PAPER, () => {}, 0.9);
	// The rod and the curtains: drawn half across at night, tied back in the morning.
	ink([[10, 8], [94, 8]], 1.6);
	for (const x of [10, 94]) marks(() => {
		fill(ellipse(x, 8, 2.2, 2.2, 12), WOOD);
		ring(ellipse(x, 8, 2.2, 2.2, 12), 1);
	});
	for (const side of [-1, 1]) {
		const outer = side < 0 ? 12 : 92;
		const reach = morning ? 8 : 18;
		const inner = outer - side * reach;
		const tie = 46;
		const cloth: P[] = morning
			? [[outer, 8], [inner, 8], [inner + side * 3, tie], [inner - side * 1, 76], [outer, 76]]
			: [[outer, 8], [inner, 8], [inner - side * 1.5, 40], [inner + side * 1, 76], [outer, 76]];
		piece(cloth, CURTAIN, () => {
			for (let k = 1; k < 3; k++) {
				const x = outer - side * (reach * k) / 3;
				ink([[x, 11], [x + side * (morning ? 1.5 : 0.5), 74]], 0.6);
			}
			if (morning) ink([[inner + side * 3.4, tie - 1.6], [outer, tie - 1.6]], 1.2);
		}, 1.2);
	}
	ox = 0;
}

function bed() {
	// The footboard and the headboard, the head end against the table.
	piece(roundRect(2, 88, 9, 182, 2.5), WOOD, () => {}, 1.3);
	piece([[104, 182], [104, 70], [106, 64], [112, 62], [118, 64], [120, 70], [120, 182]], WOOD, () => {
		ink([[108, 76], [108, 176]], 0.5);
		hatchIn([[114, 70], [119, 70], [119, 180], [114, 180]], -0.9, 1.8);
	}, 1.5);
	// The legs and the side rail.
	for (const x of [12, 96]) piece(box(x, 154, x + 6, 182), WOOD_DARK, () => {}, 1.2);
	piece(box(7, 118, 106, 156), WOOD, () => {
		ink([[12, 124], [100, 124]], 0.5);
		hatchIn([[8, 146], [105, 146], [105, 155], [8, 155]], -0.9, 1.8);
	}, 1.5);
	// The mattress: its top edge at y 104.
	piece(roundRect(8, 100, 105, 120, 3), PAPER, () => {
		ink([[10, 106], [103, 106]], 0.5);
		for (let x = 16; x < 104; x += 10) ink([[x, 110], [x, 116]], 0.4);
	}, 1.4);
	// The blanket over the foot end, its top folded back.
	const cover: P[] = [[6, 100], [14, 94], [34, 92], [52, 95], [54, 100], [55, 150], [46, 152], [36, 149], [24, 153], [14, 150], [5, 152]];
	piece(cover, BLANKET, () => {
		for (const [x, y] of [[16, 112], [30, 126], [44, 110], [22, 140], [44, 138]] as const) {
			ink([[x - 2.6, y], [x + 2.6, y]], 0.7);
			ink([[x, y - 2.6], [x, y + 2.6]], 0.7);
		}
	}, 1.5);
	piece([[48, 95.4], [55, 95], [57, 100], [58, 150], [50, 151], [49, 100]], PAPER, () => {}, 1.2);
}

function table() {
	for (const x of [128, 185]) piece(box(x, 148, x + 6, 182), WOOD_DARK, () => {}, 1.2);
	piece(box(126, 125, 193, 150), WOOD, () => {
		ink([[130, 128], [189, 128]], 0.5);
		ring(roundRect(132, 130, 187, 146, 2), 1);
		hatchIn([[180, 128], [192, 128], [192, 149], [180, 149]], -0.9, 1.8);
	}, 1.5);
	marks(() => {
		fill(ellipse(159.5, 138, 2.4, 2.4, 12), WOOD_DARK);
		ring(ellipse(159.5, 138, 2.4, 2.4, 12), 1);
	});
	piece(roundRect(122, TABLE_TOP, 197, 126, 1.5), WOOD, () => {}, 1.5);
}

function pad(morning: boolean) {
	// A tear-off pad hung on a nail: the string, the red binding, the lined sheet.
	ink([[127, 20], [160, 11], [193, 20]], 0.8);
	marks(() => {
		fill(ellipse(160, 11, 1.8, 1.8, 10), '#9a948a');
		ring(ellipse(160, 11, 1.8, 1.8, 10), 0.9);
	});
	piece([[124, 26], [196, 26], [195.4, 88], [124.6, 88]], morning ? PAPER : CREAM, () => {
		for (const y of [51, 63, 75]) ink([[129, y], [191, y]], 0.5);
	}, 1.4);
	piece(box(123, 19, 197, 27), RED, () => {
		for (const x of [132, 146, 160, 174, 188]) ink([[x, 21], [x, 25]], 0.6);
	}, 1.3);
}

function floor() {
	ink([[0, 182.4], [200, 182]], 1.1);
}

function room(morning: boolean) {
	windowFrame(morning);
	bed();
	table();
	pad(morning);
	floor();
}

// ---------------------------------------------------------------------------------------------
// The pillow: at rest on the mattress at night (x 66 to 104, its foot on y 104), pressed flat, and in the
// morning lifted up against the headboard.

function pillow(x0: number, y0: number, w: number, h: number) {
	const x1 = x0 + w;
	const y1 = y0 + h;
	// Four pinched corners, each edge bowed out between them.
	const corners: P[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
	const bow = [h * 0.16, w * 0.06, h * 0.04, w * 0.06];
	const normals: P[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
	const shape: P[] = [];
	corners.forEach((a, i) => {
		const b = corners[(i + 1) % 4]!;
		const [nx, ny] = normals[i]!;
		const mid: P = [(a[0] + b[0]) / 2 + nx * bow[i]! * 2, (a[1] + b[1]) / 2 + ny * bow[i]! * 2];
		for (let k = 0; k < 10; k++) {
			const t = k / 10;
			shape.push([(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * mid[1] + t * t * b[1]]);
		}
	});
	piece(shape, PINK, () => {
		const cx = x0 + w / 2;
		const cy = y0 + h / 2;
		ink([[cx - w * 0.16, cy - h * 0.06], [cx - w * 0.04, cy + h * 0.04]], 0.7);
		ink([[cx + w * 0.06, cy + h * 0.08], [cx + w * 0.18, cy]], 0.7);
		hatchIn([[x0 + 3, y1 - h * 0.28], [x1 - 3, y1 - h * 0.28], [x1 - 4, y1], [x0 + 4, y1]], -0.9, 1.8);
	}, 1.5);
}

// ---------------------------------------------------------------------------------------------
// The four things, each in an 18-wide cell, its foot on `foot`.

function thing(kind: Thing, x: number, foot: number) {
	const cx = x + 9;
	if (kind === 'tooth') {
		const b = foot;
		const tooth: P[] = [
			[-6, -9], [-6.6, -13], [-5, -15.6], [-2.6, -16], [0, -14.8], [2.6, -16], [5, -15.6], [6.6, -13], [6, -9],
			[5, -4.4], [4.4, 0], [2.6, 0], [1.6, -4.4], [0, -5.4], [-1.6, -4.4], [-2.6, 0], [-4.4, 0], [-5, -4.4],
		].map(([dx, dy]) => [cx + dx, b + dy] as P);
		piece(tooth, PAPER, () => {
			ink(arc(cx - 2.4, b - 11.4, 2, 2, 190, 280, 6), 0.9);
			hatchIn([[cx + 2.6, b - 9], [cx + 6, b - 9], [cx + 5, b - 4], [cx + 2.6, b - 4]], -0.9, 1.5);
		}, 1.3);
	}
	if (kind === 'pebble') {
		const shape = ellipse(cx, foot - 5.6, 8.2, 5.6, 22).map(([px, py], i) => [px, py + (i % 5 === 0 ? 0.4 : 0)] as P);
		piece(shape, PEBBLE, () => {
			for (const [dx, dy] of [[-4, -1.6], [1, -3], [3.6, 0.4], [-1, 1.4]] as const) ink([[cx + dx, foot - 5.6 + dy], [cx + dx + 0.6, foot - 5.6 + dy + 0.3]], 1);
			hatchIn(arc(cx, foot - 5.6, 8.2, 5.6, 10, 170, 10), -0.9, 1.6);
		}, 1.3);
	}
	if (kind === 'button') {
		const cy = foot - 7.6;
		piece(ellipse(cx, cy, 7.6, 7.6, 24), BUTTON, () => {
			ring(ellipse(cx, cy, 5.4, 5.4, 20), 0.8);
			for (const [dx, dy] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]] as const) {
				fill(ellipse(cx + dx, cy + dy, 1, 1, 8), '#2d2a24');
			}
		}, 1.3);
	}
	if (kind === 'popcorn') {
		const cy = foot - 7.4;
		const puff: P[] = Array.from({ length: 40 }, (_, i) => {
			const a = (i / 40) * Math.PI * 2;
			const r = 6.6 + Math.abs(Math.sin(a * 2.5)) * 1.8;
			return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.95] as P;
		});
		piece(puff, PAPER, () => {
			fill([[cx - 2.6, cy + 3.6], [cx + 2.8, cy + 3.4], [cx + 1.6, cy + 6.6], [cx - 1.4, cy + 6.8]], '#f3d36b');
			ring([[cx - 2.6, cy + 3.6], [cx + 2.8, cy + 3.4], [cx + 1.6, cy + 6.6], [cx - 1.4, cy + 6.8]], 0.8);
			ink(arc(cx - 2, cy - 1, 2.6, 2.4, 200, 330, 6), 0.7);
			ink(arc(cx + 2.6, cy + 0.6, 2.2, 2, 160, 300, 6), 0.7);
		}, 1.3);
	}
}

/** A thing held up off the table, with its shadow left on the table top. */
function lifted(kind: Thing, x: number) {
	const shadow = ellipse(x + 9, TABLE_TOP - 0.6, 6.4, 1.3, 16);
	out += `<path fill="#2d2a24" opacity=".25" d="${pathOf(at(shadow), true)}"/>`;
	thing(kind, x, TABLE_TOP - 8);
}

// ---------------------------------------------------------------------------------------------
// Coins, lying on the mattress where the pillow was.

function coin(cx: number, cy: number) {
	piece(ellipse(cx, cy, 7.4, 3, 22), GOLD, () => {
		ring(ellipse(cx, cy - 0.3, 5.2, 1.9, 16), 0.6);
	}, 1.2);
}

function sparkle(x: number, y: number) {
	ink([[x, y - 3], [x, y + 3]], 0.9);
	ink([[x - 3, y], [x + 3, y]], 0.9);
}

// ---------------------------------------------------------------------------------------------

// The room at night.
{
	begin(91001);
	room(false);
	write('toothnote-night', finish(s, VIEW, [], out));
}

// The room in the morning, the pillow up against the headboard.
{
	begin(91101);
	room(true);
	pillow(87, 70, 17, 34);
	write('toothnote-morning', finish(s, VIEW, [], out));
}

// The pillow and the things at rest, in place, for the night room while a refusal shows.
{
	begin(91201);
	pillow(66, 84, 38, 22);
	THINGS.forEach((kind, index) => thing(kind, cellX(index), TABLE_TOP));
	write('toothnote-rest', finish(s, VIEW, [], out));
}

// The pillow the reader presses: at rest, then pushed flat. Cells 48 x 32 (x 61 to 109, y 76 to 108).
{
	begin(91301);
	ox = -61;
	oy = -76;
	pillow(66, 84, 38, 22);
	ox = 48 - 61;
	pillow(66, 92, 38, 14);
	write('toothnote-pillow', finish(s, '0 0 96 32', [], out));
}

// The things the reader picks from: each at rest, then held up. Cells 18 x 30 (y 90 to 120).
{
	begin(91401);
	THINGS.forEach((kind, index) => {
		oy = -90;
		ox = index * 36 - 124;
		thing(kind, 124, TABLE_TOP);
		ox = index * 36 + 18 - 124;
		lifted(kind, 124);
	});
	write('toothnote-things', finish(s, '0 0 144 30', [], out));
}

// The table top in the morning, one frame for each thing taken.
{
	begin(91501);
	THINGS.forEach((taken, frame) => {
		ox = frame * 164;
		THINGS.forEach((kind, index) => {
			if (kind !== taken) thing(kind, cellX(index), TABLE_TOP);
		});
	});
	write('toothnote-left', finish(s, '36 0 656 190', [], out));
}

// The coins: one, then two.
{
	begin(91601);
	coin(74, 103);
	sparkle(64, 95);
	ox = 164;
	coin(68, 103.2);
	coin(78, 101.6);
	sparkle(60, 95);
	sparkle(84, 93);
	write('toothnote-coins', finish(s, '36 0 328 190', [], out));
}

// The tiny note, 72 x 38, folded once.
{
	begin(91701);
	piece([[2, 3], [70, 2], [69.4, 36], [2.6, 36.4]], PAPER, () => {
		ink([[3, 14], [69, 13.4]], 0.4);
	}, 1.1);
	write('toothnote-tiny', finish(s, '0 0 72 38', [], out));
}
