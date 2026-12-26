// The robot check for API routes "one function answers a request": the card, its header washes, nine near-duck pictures and a tile back, the party duck the grid turns into, the tick and the quack bubble.
// Run from website/: node --experimental-strip-types scripts/example-art/api-endpoint-r6-duckcheck.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const WATER = '#bfdcec';
const SKY = '#d8eaf4';
const GRASS = '#c8e3a8';
const BATH = '#f6dbe6';
const WALL = '#f3e4c8';
const WHITE = '#fbf8ef';
const GREY = '#dcd7cc';
const HEAD = '#5fa866';
const CHEST = '#b8876a';
const ORANGE = '#f2a35a';
const WOOD = '#d9a66c';
const PLANK = '#c08d5a';
const GOOSE = '#c4b39b';
const NECK = '#4d463d';
const PLATY = '#9c7656';
const BILL = '#7f8b95';
const BACK = '#efe6d2';

let s: Sheet = sheet(1);
let out = '';
// Every drawing is made in a 60 unit tile and placed by this.
let place = (p: P): P => p;
let scale = 1;

const at = (pts: P[]): P[] => pts.map(place);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1) => draw(s, at(pts), w * scale);
const ring = (pts: P[], w = 1.2) => loop(s, at(pts), w * scale);
const hatchIn = (poly: P[], angle = -0.9, gap = 1.8) => shade(s, at(poly), angle, gap * scale);
const spot = (x: number, y: number, r: number) => {
	const [cx, cy] = place([x, y]);
	s.ink += pathOf(ellipse(cx, cy, r * scale, r * scale * 1.1, 10), true);
};

/** One opaque piece in dark ink: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.2) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

function marks(extra: () => void) {
	out += part(s, extra);
}

function capsule(a: P, b: P, ra: number, rb: number): P[] {
	const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
	return [...arc(b[0], b[1], rb, rb, deg - 90, deg + 90, 7), ...arc(a[0], a[1], ra, ra, deg + 90, deg + 270, 7)];
}

/** A floating bird's body: an egg on its side with the tail pulled up to a point at the back. */
function hull(cx: number, cy: number, rx: number, ry: number, tail: P): P[] {
	return [...arc(cx, cy, rx, ry, 215, -15, 24), tail, ...arc(cx + rx * 0.05, cy + ry * 0.1, rx * 0.95, ry * 1.1, 300, 220, 10)];
}

const wave = (x0: number, x1: number, y: number): P[] =>
	Array.from({ length: Math.round((x1 - x0) / 2) + 1 }, (_, i) => [x0 + i * 2, y + Math.sin(i * 0.9) * 0.9] as P);

function background(colour: string) {
	out += part(s, () => fill(box(0, 0, 60, 60), colour));
}

function water(y = 44) {
	const top = wave(-1, 61, y);
	piece([...top, [61, 61], [-1, 61]], WATER, () => {
		ink(wave(6, 22, y + 6), 0.7);
		ink(wave(34, 54, y + 10), 0.7);
	}, 0.9);
}

function grass(y = 48) {
	piece([[-1, y], [61, y - 1], [61, 61], [-1, 61]], GRASS, () => {
		for (const x of [6, 13, 27, 41, 50, 56]) ink([[x, y + 6], [x + 1, y + 2.5], [x + 2.5, y + 6]], 0.7);
	}, 0.9);
}

function duckBill(x: number, y: number, colour: string, k = 1) {
	piece([[x, y - 2.2 * k], [x - 7 * k, y - 1.4 * k], [x - 8 * k, y + 0.6 * k], [x - 6.5 * k, y + 2.4 * k], [x, y + 2 * k]], colour, () => ink([[x - 0.5, y + 0.3 * k], [x - 6.5 * k, y + 0.6 * k]], 0.6), 1);
}

function eye(x: number, y: number, r = 1.1) {
	marks(() => spot(x, y, r));
}

// A mallard drake on a pond: green head, white collar, brown chest.
function mallard() {
	background(SKY);
	piece(hull(33, 38, 17, 9, [53, 29]), GREY, () => {
		hatchIn([[24, 41], [48, 41], [46, 46], [26, 46]], -0.4, 1.8);
		ink(arc(36, 36, 11, 5, 200, 340, 10), 0.9);
		ink([[44, 34], [50, 33], [52, 36]], 0.8);
	});
	piece(arc(21, 39, 7.5, 7, 90, 290, 12), CHEST, () => hatchIn([[15, 38], [22, 38], [22, 45], [15, 45]], -0.9, 2));
	piece(capsule([22, 33], [18, 25], 6, 5.5), WHITE);
	piece(ellipse(17, 21, 7.5, 7, 22), HEAD, () => hatchIn([[13, 23], [23, 23], [23, 27], [13, 27]], -0.6, 1.6));
	marks(() => ink(arc(20, 30, 5, 1.6, 10, 170, 8), 1.1));
	duckBill(11, 22.5, YELLOW);
	eye(16, 19.5);
	marks(() => ink([[51, 30], [54, 27.5], [52.5, 31]], 0.8));
	water(44);
}

// A duckling on the grass: round, fluffy, with an orange bill and two orange feet.
function duckling() {
	background(SKY);
	grass(47);
	const fuzz = (cx: number, cy: number, rx: number, ry: number) =>
		Array.from({ length: 30 }, (_, i) => {
			const a = (i / 30) * Math.PI * 2;
			const k = i % 2 ? 1 : 1.08;
			return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as P;
		});
	piece([[30, 46], [27, 52], [24, 53], [31, 53], [33, 47]], ORANGE, () => {}, 0.9);
	piece([[38, 46], [37, 52], [34, 53], [41, 53], [41, 47]], ORANGE, () => {}, 0.9);
	piece(fuzz(35, 39, 13, 10), YELLOW, () => {
		hatchIn([[27, 43], [46, 43], [44, 48], [29, 48]], -0.5, 1.8);
		ink(arc(38, 38, 7, 4, 200, 330, 8), 0.8);
	});
	piece(fuzz(22, 26, 8.5, 8), YELLOW);
	marks(() => ink([[20, 18], [21, 15.5], [23, 18]], 0.8));
	duckBill(15, 27.5, ORANGE, 0.7);
	eye(20.5, 24.5, 1.2);
}

// A rubber duck in the bath: tiles behind, bubbles in front.
function rubber() {
	background(BATH);
	marks(() => {
		for (const x of [15, 30, 45]) ink([[x, 0], [x, 38]], 0.6);
		for (const y of [12, 26]) ink([[0, y], [60, y]], 0.6);
	});
	piece([...arc(32, 40, 16, 10, 100, 350, 20), [50, 30], [47, 36]], YELLOW, () => {
		ink(arc(34, 38, 8, 4, 200, 340, 8), 0.8);
		hatchIn([[22, 44], [46, 44], [44, 49], [24, 49]], -0.5, 1.8);
	});
	piece(ellipse(22, 24, 9, 8.5, 22), YELLOW, () => ink(arc(19, 21, 4, 3.5, 200, 260, 5), 1.4));
	piece([[16, 24], [8, 23.5], [6.5, 26.5], [8.5, 29.5], [16, 28.5]], ORANGE, () => ink([[16, 26.5], [9, 26.6]], 0.6), 1);
	out += part(s, () => {
		fill(ellipse(21, 22, 2.2, 2.4, 12), WHITE);
		ring(ellipse(21, 22, 2.2, 2.4, 12), 0.8);
		spot(21.4, 22.6, 1);
	});
	water(45);
	for (const [x, y, r] of [[10, 44, 2.6], [15, 42.5, 1.7], [48, 45, 2.2], [53, 43, 1.5]] as const)
		piece(ellipse(x, y, r, r, 12), WHITE, () => {}, 0.8);
}

// A wooden decoy on a shelf, price tag and all.
function decoy() {
	background(WALL);
	piece(box(-1, 46, 61, 52), PLANK, () => ink([[0, 49], [60, 49]], 0.5));
	piece(hull(33, 37, 17, 8.5, [53, 29]), WOOD, () => {
		for (const dy of [0, 3, 6]) ink(arc(34, 40 + dy, 13, 2.5, 190, 350, 8), 0.6);
		ink(arc(36, 35, 11, 4.5, 200, 340, 10), 0.8);
	});
	piece(capsule([22, 34], [18, 26], 5.5, 5), WOOD);
	piece(ellipse(17, 22, 7.2, 6.8, 22), '#8db07c', () => ink(arc(17, 22, 4, 3, 30, 150, 6), 0.6));
	duckBill(11, 23.5, '#e3c36a');
	eye(15.5, 20.5);
	piece(box(16, 44, 50, 46.5), PLANK);
	marks(() => ink([[47, 30], [50, 22], [52, 18]], 0.6));
	piece([[48, 13], [57, 11], [58, 18], [49, 20]], WHITE, () => {
		ink([[50, 15.5], [55, 14.5]], 0.6);
		spot(56.2, 12.4, 0.7);
	}, 0.9);
}

// A goose on the grass: long black neck, white chin strap.
function goose() {
	background(SKY);
	grass(50);
	piece([[33, 46], [32, 55], [29, 56], [35, 56], [35, 46]], '#3d3832', () => {}, 0.8);
	piece([[40, 46], [41, 55], [38, 56], [44, 56], [43, 46]], '#3d3832', () => {}, 0.8);
	piece(hull(37, 39, 15, 8.5, [55, 34]), GOOSE, () => {
		ink(arc(40, 37, 10, 4.5, 200, 340, 10), 0.9);
		hatchIn([[30, 42], [50, 42], [48, 47], [32, 47]], -0.4, 1.6);
	});
	piece(capsule([26, 35], [17, 13], 4.5, 3.3), NECK);
	piece(ellipse(16, 11, 5, 4.2, 18), NECK, () => {});
	piece([[13.5, 12], [15, 15.5], [19, 15], [18.5, 12]], WHITE, () => {}, 0.7);
	piece([[12, 9.5], [6, 10.8], [6.5, 12.2], [12, 12.6]], '#3d3832', () => {}, 0.8);
	piece(ellipse(15, 9.6, 1.3, 1.3, 10), WHITE, () => spot(14.8, 9.7, 0.6), 0.5);
}

// A swan: white, its neck an S, an orange bill with a black knob.
function swan() {
	background(SKY);
	piece(hull(36, 37, 17, 10, [55, 24]), WHITE, () => {
		ink(arc(40, 33, 12, 6, 200, 340, 10), 0.9);
		ink(arc(44, 29, 8, 5, 190, 300, 8), 0.8);
		hatchIn([[26, 42], [50, 42], [48, 47], [28, 47]], -0.4, 2);
	});
	const neck: P[] = [[26, 34], [22, 28], [21, 20], [24, 13], [22, 8.5], [18, 8.5]];
	const back: P[] = [[17.5, 11.5], [19.5, 12], [18, 18], [17, 25], [20.5, 33], [22, 38]];
	piece([...neck, ...back], WHITE);
	piece(ellipse(19, 9, 4.2, 3.6, 16), WHITE);
	piece([[16, 8], [9, 11], [9.5, 12.5], [16, 11.5]], ORANGE, () => {}, 0.8);
	marks(() => spot(16, 9.2, 1.2));
	eye(19.5, 8.2, 0.9);
	water(44);
}

// A cloud in the shape of a duck, in a blue sky.
function cloud() {
	background(SKY);
	const puffs: [number, number, number][] = [
		[16, 19, 7.5], [10, 22, 3.6], [5.5, 23, 2.8], [21, 27, 5], [25, 35, 6.5], [34, 33, 7.5], [43, 32, 7], [50, 27, 5],
		[54, 22, 3.6], [22, 41, 5], [31, 42, 6], [40, 41.5, 6], [48, 38, 5.5],
	];
	marks(() => {
		for (const [x, y, r] of puffs) ring(ellipse(x, y, r, r * 0.92, 18), 1.1);
	});
	out += part(s, () => {
		for (const [x, y, r] of puffs) fill(ellipse(x, y, r - 1, r * 0.92 - 1, 18), WHITE);
	});
	marks(() => {
		spot(15, 17.5, 0.9);
		ink(arc(36, 36, 8, 3.5, 200, 330, 8), 0.7);
	});
	piece(ellipse(52, 9, 4.5, 4.5, 16), YELLOW, () => {
		for (let a = 0; a < 360; a += 45) {
			const r = (a * Math.PI) / 180;
			ink([[52 + Math.cos(r) * 6, 9 + Math.sin(r) * 6], [52 + Math.cos(r) * 7.8, 9 + Math.sin(r) * 7.8]], 0.7);
		}
	}, 0.9);
}

// A platypus on the river bank: a duck's bill on something that is not a duck at all.
function platypus() {
	background(SKY);
	grass(46);
	piece([[50, 38], [59, 36], [60, 44], [51, 45]], '#7a5c44', () => hatchIn([[50, 38], [59, 36], [60, 44], [51, 45]], 0.6, 1.4), 1);
	for (const x of [24, 32, 40, 46]) piece([[x, 42], [x - 1.5, 49], [x - 4, 50], [x + 3, 50], [x + 2, 42]], '#6b5240', () => {}, 0.8);
	piece(ellipse(35, 38, 17, 7.5, 26), PLATY, () => {
		hatchIn([[22, 40], [50, 40], [48, 45], [24, 45]], -0.4, 1.6);
		ink(arc(36, 37, 12, 4, 200, 340, 10), 0.6);
	});
	piece(ellipse(19, 36, 6.5, 5.5, 20), PLATY);
	piece([[14, 33.5], [4, 33], [2, 36], [4, 39.5], [14, 39]], BILL, () => {
		spot(6, 34.6, 0.5);
		spot(8, 34.4, 0.5);
	}, 1);
	eye(18, 34);
}

// A hen on the grass: red comb, pointed beak, tail up.
function chicken() {
	background(SKY);
	grass(48);
	piece([[31, 44], [30, 54], [27, 55], [33, 55], [33, 44]], ORANGE, () => {}, 0.8);
	piece([[37, 44], [38, 54], [35, 55], [41, 55], [40, 44]], ORANGE, () => {}, 0.8);
	piece([[42, 34], ...arc(46, 29, 10, 13, 240, 345, 10), [52, 36]], WHITE, () => {
		ink([[45, 32], [44, 20]], 0.6);
		ink([[47, 32], [51, 19]], 0.6);
		ink([[49, 33], [55, 24]], 0.6);
	});
	piece([...arc(35, 37, 14, 10, 90, 330, 20), [44, 28]], WHITE, () => {
		ink(arc(38, 36, 9, 5, 200, 340, 10), 0.9);
		hatchIn([[26, 41], [46, 41], [44, 46], [28, 46]], -0.4, 2);
	});
	piece(ellipse(24, 22, 6.5, 6.5, 20), WHITE);
	piece([[19, 16], [20, 12], [22, 14], [24, 11], [25.5, 14], [28, 12.5], [27.5, 17]], RED, () => {}, 0.8);
	piece([[18.5, 21], [13, 23], [18.5, 24.5]], YELLOW, () => {}, 0.8);
	piece(ellipse(19.5, 27, 1.8, 2.6, 12), RED, () => {}, 0.7);
	eye(22.5, 20.5);
}

// The back of a tile, seen while it turns over.
function back() {
	background(BACK);
	marks(() => {
		ring(roundRect(4, 4, 56, 56, 3, 4), 0.9);
		hatchIn(box(6, 6, 54, 54), -0.8, 2.2);
	});
}

/** One sprite: each drawing in its own 60 unit cell, side by side. */
function sprite(drawings: (() => void)[], seed: number): string {
	s = sheet(seed);
	out = '';
	drawings.forEach((drawing, i) => {
		place = ([x, y]) => [x + i * 60, y];
		drawing();
	});
	place = (p) => p;
	return finish(s, `0 0 ${drawings.length * 60} 60`, [], out);
}

// The card's paper and frame; the washes, tiles and button sit on it.
function card(): string {
	s = sheet(3101);
	out = '';
	const edge = roundRect(3, 3, 197, 267, 9, 6);
	loop(s, edge, 1.8);
	loop(s, roundRect(9, 9, 191, 47, 5, 5), 1.1);
	draw(s, [[6, 240], [194, 240]], 1);
	return finish(s, '0 0 200 270', [edge]);
}

// The header's three washes: asking, refused, let in.
function heads(): string {
	s = sheet(3201);
	out = '';
	[YELLOW, PINK, GREEN].forEach((colour, i) => {
		out += part(s, () => {
			const band = roundRect(1 + i * 182, 1, 181 + i * 182, 37, 5, 5);
			s.wash += `<path fill="${colour}" d="${pathOf(band, true)}"/>`;
			shade(s, [[150 + i * 182, 30], [180 + i * 182, 6], [180 + i * 182, 36], [140 + i * 182, 36]], -0.9, 2.6);
		});
	});
	return finish(s, `0 0 ${3 * 182} 38`, [], out);
}

// The party duck the nine tiles turn into, 182 square to match the grid and its gaps.
function party(): string {
	s = sheet(3301);
	out = '';
	scale = 3;
	place = ([x, y]) => [x * 3 + 1, y * 3 + 1];
	mallard();
	piece([[10, 15], [20, 1.5], [24, 14]], PINK, () => {
		for (const [x, y] of [[17, 10], [20, 6], [21, 12]] as const) spot(x, y, 0.6);
	}, 1);
	marks(() => spot(20, 1.5, 1.2));
	const bits: [number, number, string][] = [[34, 8, YELLOW], [44, 15, PINK], [52, 6, GREEN], [30, 20, RED], [56, 18, YELLOW], [40, 4, '#7fb0d8'], [6, 34, PINK], [4, 8, GREEN]];
	for (const [x, y, colour] of bits) piece([[x, y], [x + 2.6, y + 0.8], [x + 2, y + 2.8], [x - 0.6, y + 2]], colour, () => {}, 0.5);
	scale = 1;
	place = (p) => p;
	return finish(s, '0 0 182 182', [], out);
}

// The tick on a picked tile.
function tick(): string {
	s = sheet(3401);
	out = '';
	out += part(s, () => {
		fill(ellipse(10, 10, 8.4, 8.4, 24), PINK);
		ring(ellipse(10, 10, 8.4, 8.4, 24), 1.3);
		ink([[5.5, 10.5], [8.6, 13.6], [14.6, 6.6]], 1.6);
	});
	return finish(s, '0 0 20 20', [], out);
}

// The quack bubble, its tail down to the left.
function bubble(): string {
	s = sheet(3501);
	out = '';
	const shape: P[] = [...arc(40, 18, 37, 15, 120, 420, 40).slice(0, -1), [14, 38], [22, 31]];
	out += part(s, () => {
		fill(shape, WHITE);
		ring(shape, 1.4);
	});
	return finish(s, '0 0 80 42', [], out);
}

write('api-endpoint-r6-card', card());
write('api-endpoint-r6-heads', heads());
write('api-endpoint-r6-tiles', sprite([mallard, goose, rubber, cloud, duckling, decoy, swan, platypus, chicken, back], 3001));
write('api-endpoint-r6-party', party());
write('api-endpoint-r6-tick', tick());
write('api-endpoint-r6-bubble', bubble());
