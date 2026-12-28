// The bookshop for Lazy chunks' "a part nobody uses costs nothing to run": a lamp over a turntable stand, a two-shelf bookcase of six poster covers, the covers' backs, spines and page edges, and the shelf labels.
import { YELLOW, PINK, arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const WOOD = '#d9b48a';
const INK = '#2d2a24';

// Covers are poster prints: solid colour, the same in both themes, dark ink on top.
const NAVY = '#33467a';
const SEA = '#5f8fc9';
const CREAM = '#f4ead2';
const CORAL = '#ee8a6b';
const RED = '#d9534a';
const TEAL = '#3f8f8a';
const MUSTARD = '#e9b949';
const ORANGE = '#e8833a';
const GREEN = '#6fae5a';
const PLUM = '#7d4f86';

// One cover is 60 x 84; the sheet holds six side by side. The top 18 units are the title band.
const W = 60;
const H = 84;
const BAND = 18;

interface Print {
	fills: string;
	s: Sheet;
}

const print = (seed: number): Print => ({ fills: '', s: sheet(seed) });
const flat = (p: Print, poly: P[], colour: string) =>
	void (p.fills += `<path fill="${colour}" d="${wash(poly, p.s.seed++, 0.4, 0.8)}"/>`);
const solid = (p: Print, poly: P[], colour: string) => void (p.fills += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);

function ground(p: Print, x: number, colour: string) {
	solid(p, box(x, 0, x + W, H), colour);
	solid(p, box(x, 0, x + W, BAND), CREAM);
	draw(p.s, [[x + 3, BAND], [x + W - 3, BAND + 0.3]], 0.9);
}

function whale(p: Print, x: number) {
	ground(p, x, NAVY);
	flat(p, ellipse(x + 40, 34, 11, 11, 24), CREAM);
	const sea: P[] = [[x, 62], ...Array.from({ length: 13 }, (_, i) => [x + i * 5, 60 + Math.sin(i * 1.3) * 2] as P), [x + W, H], [x, H]];
	flat(p, sea, SEA);
	// A tail rising out of the sea, flukes spread.
	const tail: P[] = [[x + 24, 64], [x + 26, 50], [x + 22, 42], [x + 12, 38], [x + 18, 34], [x + 28, 40], [x + 32, 34], [x + 44, 30], [x + 38, 38], [x + 33, 46], [x + 34, 64]];
	flat(p, tail, INK);
	for (const [a, b] of [[8, 70], [40, 74], [20, 79]]) draw(p.s, [[x + a, b], [x + a + 8, b - 1]], 0.8);
	draw(p.s, [[x + 22, 62], [x + 36, 62]], 1.1);
}

function planet(p: Print, x: number) {
	ground(p, x, PLUM);
	for (const [a, b] of [[8, 26], [50, 24], [44, 40], [12, 46], [28, 30]]) {
		draw(p.s, [[x + a - 1.4, b], [x + a + 1.4, b]], 0.7);
		draw(p.s, [[x + a, b - 1.4], [x + a, b + 1.4]], 0.7);
	}
	flat(p, ellipse(x + 30, 96, 40, 34, 40), RED);
	loop(p.s, arc(x + 30, 96, 40, 34, 180, 360, 30), 1.3);
	for (const [a, b, r] of [[16, 72, 4], [40, 70, 3], [28, 80, 2.5]]) loop(p.s, ellipse(x + a, b, r, r * 0.6, 12), 0.8);
	// A little rocket climbing away, its flame yellow.
	const rocket: P[] = [[x + 38, 52], [x + 42, 40], [x + 46, 52]];
	flat(p, [[x + 39.5, 52], [x + 42, 60], [x + 44.5, 52]], MUSTARD);
	flat(p, rocket, CREAM);
	loop(p.s, rocket, 1);
	draw(p.s, [[x + 37, 54], [x + 39, 50]], 0.9);
	draw(p.s, [[x + 47, 54], [x + 45, 50]], 0.9);
}

function train(p: Print, x: number) {
	ground(p, x, TEAL);
	// Stars, then the headlight's beam fanning towards the reader along the rails.
	for (const [a, b] of [[8, 26], [50, 30], [12, 40], [46, 22]]) loop(p.s, ellipse(x + a, b, 0.9, 0.9, 6), 0.5);
	flat(p, [[x + 26, 50], [x + 34, 50], [x + W, 80], [x + W, H], [x, H], [x, 80]], MUSTARD);
	// The engine's nose: a rounded cab, two windows, a lamp, a red buffer beam.
	const cab: P[] = [[x + 15, 70], [x + 15, 36], ...arc(x + 30, 36, 15, 12, 180, 360, 14), [x + 45, 70]];
	flat(p, cab, NAVY);
	loop(p.s, cab, 1.2);
	for (const a of [19, 32]) {
		flat(p, box(x + a, 30, x + a + 9, 39), '#cfe3e8');
		loop(p.s, box(x + a, 30, x + a + 9, 39), 0.8);
	}
	flat(p, ellipse(x + 30, 50, 4.5, 4.5, 16), '#fff4c2');
	loop(p.s, ellipse(x + 30, 50, 4.5, 4.5, 16), 0.9);
	flat(p, box(x + 13, 64, x + 47, 71), RED);
	loop(p.s, box(x + 13, 64, x + 47, 71), 1);
	for (const a of [17, 43]) loop(p.s, ellipse(x + a, 67.5, 2.2, 2.2, 10), 0.8);
	draw(p.s, [[x + 24, 71], [x + 8, 84]], 1.1);
	draw(p.s, [[x + 36, 71], [x + 52, 84]], 1.1);
	for (const b of [75, 80]) draw(p.s, [[x + 30 - (b - 66) * 1.3, b], [x + 30 + (b - 66) * 1.3, b]], 0.8);
}

function fox(p: Print, x: number) {
	ground(p, x, GREEN);
	const head: P[] = [[x + 12, 30], [x + 22, 42], [x + 38, 42], [x + 48, 30], [x + 46, 52], [x + 30, 72], [x + 14, 52]];
	flat(p, head, ORANGE);
	flat(p, [[x + 14, 52], [x + 30, 72], [x + 22, 54]], CREAM);
	flat(p, [[x + 46, 52], [x + 30, 72], [x + 38, 54]], CREAM);
	loop(p.s, head, 1.2);
	flat(p, [[x + 27, 68], [x + 33, 68], [x + 30, 73]], INK);
	for (const a of [23, 37]) {
		draw(p.s, [[x + a - 3, 50], [x + a, 48], [x + a + 3, 50]], 1.2);
	}
	// Snow falling past him.
	for (const [a, b] of [[6, 24], [54, 40], [8, 70], [52, 74], [40, 26], [20, 80]]) loop(p.s, ellipse(x + a, b, 1.2, 1.2, 8), 0.6);
}

function vault(p: Print, x: number) {
	ground(p, x, CORAL);
	flat(p, ellipse(x + 30, 52, 22, 22, 32), '#c9c2b4');
	loop(p.s, ellipse(x + 30, 52, 22, 22, 32), 1.3);
	loop(p.s, ellipse(x + 30, 52, 17, 17, 28), 0.9);
	for (let k = 0; k < 6; k++) {
		const a = (k / 6) * Math.PI * 2 + 0.3;
		draw(p.s, [[x + 30 + Math.cos(a) * 4, 52 + Math.sin(a) * 4], [x + 30 + Math.cos(a) * 14, 52 + Math.sin(a) * 14]], 1.4);
	}
	flat(p, ellipse(x + 30, 52, 4, 4, 12), INK);
	// A pink diamond peeking from behind the door.
	const gem: P[] = [[x + 48, 70], [x + 52, 66], [x + 56, 70], [x + 52, 78]];
	flat(p, gem, PINK);
	loop(p.s, gem, 0.9);
	for (const a of [18, 42]) loop(p.s, ellipse(x + a, 32, 1.5, 1.5, 8), 0.7);
}

function tomato(p: Print, x: number) {
	ground(p, x, MUSTARD);
	const fruit = ellipse(x + 30, 54, 22, 19, 36);
	flat(p, fruit, RED);
	loop(p.s, fruit, 1.3);
	draw(p.s, arc(x + 22, 50, 8, 7, 200, 260, 6), 1.1);
	const leaves: P[] = [[x + 30, 36], [x + 22, 33], [x + 27, 38], [x + 20, 40], [x + 29, 40], [x + 30, 44], [x + 32, 40], [x + 40, 40], [x + 33, 38], [x + 38, 33]];
	flat(p, leaves, GREEN);
	loop(p.s, leaves, 0.9);
	// A fork stuck in it, standing up.
	draw(p.s, [[x + 42, 46], [x + 50, 22]], 1.8);
	for (const d of [-2.4, 0, 2.4]) draw(p.s, [[x + 50 + d * 0.9, 22 + d * 0.3], [x + 51.5 + d * 0.9, 17.5 + d * 0.3]], 0.9);
	flat(p, ellipse(x + 30, 78, 24, 3, 16), '#c79a3a');
}

const COVERS = [whale, planet, train, fox, vault, tomato];
const SPINE_COLOURS = [NAVY, PLUM, TEAL, GREEN, CORAL, MUSTARD];

function printed(p: Print, view: string): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${p.fills}<path fill="none" stroke="${INK}" stroke-width=".7" stroke-linecap="round" opacity=".75" d="${p.s.hatch}"/><path fill="${INK}" d="${p.s.ink}"/></svg>`;
}

function covers(): string {
	const p = print(7101);
	COVERS.forEach((cover, i) => cover(p, i * W));
	return printed(p, `0 0 ${W * 6} ${H}`);
}

// The backs: the cover's colour, a cream panel and a barcode.
function backs(): string {
	const p = print(7201);
	SPINE_COLOURS.forEach((colour, i) => {
		const x = i * W;
		solid(p, box(x, 0, x + W, H), colour);
		flat(p, box(x + 8, 14, x + 52, 50), CREAM);
		for (let k = 0; k < 5; k++) draw(p.s, [[x + 12, 20 + k * 6], [x + 48 - (k % 2) * 8, 20 + k * 6]], 0.6);
		flat(p, box(x + 32, 60, x + 52, 76), '#fffaf0');
		for (let k = 0; k < 12; k++) draw(p.s, [[x + 34 + k * 1.5, 62], [x + 34 + k * 1.5, 72]], k % 3 === 0 ? 0.9 : 0.5);
	});
	return printed(p, `0 0 ${W * 6} ${H}`);
}

// The spines, 10 x 84: the colour with a band top and bottom.
function spines(): string {
	const p = print(7301);
	SPINE_COLOURS.forEach((colour, i) => {
		const x = i * 10;
		solid(p, box(x, 0, x + 10, H), colour);
		solid(p, box(x, 6, x + 10, 9), CREAM);
		solid(p, box(x, 75, x + 10, 78), CREAM);
	});
	return printed(p, `0 0 60 ${H}`);
}

// The page edge, 10 x 84, seen from the side.
function pages(): string {
	const p = print(7401);
	solid(p, box(0, 0, 10, H), '#fbf5e6');
	for (let k = 1; k < 10; k++) draw(p.s, [[k, 1], [k + 0.1, H - 1]], 0.25);
	return printed(p, `0 0 10 ${H}`);
}

// The scene, 240 x 330: lamp, rays, the turntable stand, and the bookcase with two ledges.
function shop(): string {
	const s = sheet(7501);
	const wood: P[][] = [];
	const plank = (x0: number, y0: number, x1: number, y1: number) => {
		const shape = box(x0, y0, x1, y1);
		wood.push(shape);
		dab(s, shape, WOOD);
	};

	// The lamp hanging on its cord.
	draw(s, [[120, 0], [120.3, 12]], 1.1);
	const lampShade: P[] = [[110, 12], [130, 12], [146, 30], [94, 30]];
	dab(s, lampShade, "#9cc7a4");
	dab(s, ellipse(120, 32, 6, 3.5, 12), YELLOW);
	for (const [a, b, c, d] of [[100, 38, 92, 48], [120, 40, 120, 48], [140, 38, 148, 48], [110, 40, 106, 47], [130, 40, 134, 47]]) draw(s, [[a, b], [c, d]], 0.7);

	// The stand: a round wooden turntable on a short foot.
	const top = ellipse(120, 146, 36, 6, 30);
	const body: P[] = [[84, 146], [84, 152], ...arc(120, 152, 36, 6, 180, 0, 20).reverse(), [156, 146]];
	plank(84, 146, 156, 152);
	dab(s, top, WOOD);
	const foot: P[] = [[108, 157], [112, 162], [128, 162], [132, 157]];
	dab(s, foot, WOOD);

	// The bookcase: sides, top, two ledges and a base.
	plank(12, 162, 228, 168);
	plank(12, 168, 20, 328);
	plank(220, 168, 228, 328);
	plank(20, 232, 220, 244);
	plank(20, 308, 220, 320);
	plank(12, 320, 228, 328);

	const woodInk = onAccent(s, () => {
		loop(s, lampShade, 1.3);
		loop(s, ellipse(120, 32, 6, 3.5, 12), 0.9);
		loop(s, top, 1.3);
		draw(s, [[84, 146], [84, 152], ...arc(120, 152, 36, 6, 180, 0, 20).reverse().slice(1), [156, 146]], 1.3);
		loop(s, foot, 1.1);
		for (const shape of wood.slice(1)) loop(s, shape, 1.3);
		for (const x of [36, 82, 150, 196]) draw(s, [[x, 236], [x + 14, 237]], 0.5);
		for (const x of [44, 110, 170]) draw(s, [[x, 312], [x + 16, 313]], 0.5);
		shade(s, box(84, 148, 156, 152), -0.9, 2);
	});
	void body;
	// The back of each shelf, in shadow under its top board.
	shade(s, box(21, 169, 219, 182), 0.5, 4);
	shade(s, box(21, 245, 219, 258), 0.5, 4);

	// On top, left of the stand: a pot plant and two books lying flat.
	const pot: P[] = [[30, 146], [48, 146], [45, 162], [33, 162]];
	dab(s, pot, '#e0937a');
	const leaves = [ellipse(34, 136, 4, 9, 12), ellipse(44, 134, 4, 10, 12), ellipse(39, 130, 3.5, 12, 12)];
	for (const leaf of leaves) dab(s, leaf, '#8fc07a');
	const lying = [box(54, 155, 82, 162), box(57, 149, 79, 155)];
	dab(s, lying[0]!, '#7fb0d8');
	dab(s, lying[1]!, '#f7a8c4');
	const topInk = onAccent(s, () => {
		loop(s, pot, 1.2);
		draw(s, [[30, 149], [48, 149]], 0.8);
		for (const leaf of leaves) loop(s, leaf, 0.9);
		for (const book of lying) loop(s, book, 1);
		draw(s, [[57, 158.5], [79, 158.5]], 0.5);
	});
	// Bunting across the top of the wall, a framed print on the left and a clock on the right.
	const sag = (x: number) => 4 + 16 * Math.sin((x / 240) * Math.PI);
	for (const [from, to] of [[0, 94], [146, 240]]) draw(s, Array.from({ length: 13 }, (_, i) => from + ((to - from) * i) / 12).map((x) => [x, sag(x)] as P), 0.8);
	const flags: P[][] = [];
	const FLAGS = [PINK, YELLOW, '#8fc07a', '#7fb0d8'];
	for (let k = 0; k < 11; k++) {
		const x = 8 + k * 21.6;
		if (x + 10 > 94 && x < 146) continue;
		const flag: P[] = [[x, sag(x)], [x + 10, sag(x + 10)], [x + 5, sag(x + 5) + 11]];
		flags.push(flag);
		dab(s, flag, FLAGS[k % 4]!);
	}
	const print_: P[] = box(22, 62, 60, 104);
	dab(s, box(26, 66, 56, 100), '#c9dfe9');
	dab(s, [[26, 100], [36, 84], [44, 92], [50, 82], [56, 100]], '#8fc07a');
	dab(s, ellipse(47, 74, 4, 4, 12), YELLOW);
	const face = ellipse(206, 82, 15, 15, 30);
	dab(s, face, '#fbf5e6');
	const wallInk = onAccent(s, () => {
		for (const flag of flags) loop(s, flag, 0.8);
		loop(s, print_, 1.3);
		loop(s, box(26, 66, 56, 100), 0.7);
		draw(s, [[26, 100], [36, 84], [44, 92], [50, 82], [56, 100]], 0.8);
		loop(s, ellipse(47, 74, 4, 4, 12), 0.7);
		loop(s, face, 1.3);
		for (let k = 0; k < 12; k++) {
			const a = (k / 12) * Math.PI * 2;
			draw(s, [[206 + Math.cos(a) * 12, 82 + Math.sin(a) * 12], [206 + Math.cos(a) * 13.5, 82 + Math.sin(a) * 13.5]], 0.6);
		}
		draw(s, [[206, 82], [206, 72]], 1.1);
		draw(s, [[206, 82], [213, 85]], 1.1);
	});
	draw(s, [[41, 62], [41, 52]], 0.6);
	return finish(s, '0 0 240 330', [], woodInk + topInk + wallInk);
}

// A shelf label, 44 x 12: blank, and with a pink stamp mark at its left end. Paper and ink are the same in both themes.
function labels(): string {
	const p = print(7601);
	for (const x of [0, 44]) {
		flat(p, box(x + 1, 1, x + 43, 11), '#fbf5e6');
		loop(p.s, box(x + 1, 1, x + 43, 11), 0.6);
	}
	flat(p, ellipse(44 + 7, 6, 3.6, 3.6, 12), PINK);
	draw(p.s, [[44 + 5.4, 6.4], [44 + 6.8, 8], [44 + 9, 4.6]], 0.8);
	return printed(p, '0 0 88 12');
}

// The shop cat, 50 x 40 a frame, standing on the frame's bottom edge: asleep curled up, then sitting up, put out.
function cat(): string {
	const s = sheet(7701);
	const GINGER = '#f0b27a';
	const shapes: P[][] = [];
	const fur = (poly: P[]) => {
		shapes.push(poly);
		dab(s, poly, GINGER);
	};
	const body = ellipse(27, 30, 18, 9.5, 30);
	const head = ellipse(13, 30, 7.5, 6.5, 20);
	const ears: P[][] = [[[7, 26], [8, 19], [12, 24]], [[14, 24], [18, 19], [19, 26]]];
	fur(body);
	fur(head);
	for (const ear of ears) fur(ear);
	const sitBody: P[] = [[66, 40], [64, 28], [70, 18], [80, 18], [86, 28], [84, 40]];
	const sitHead = ellipse(75, 13, 8, 7, 20);
	const sitEars: P[][] = [[[68, 10], [68, 2], [73, 7]], [[77, 7], [82, 2], [82, 10]]];
	fur(sitBody);
	fur(sitHead);
	for (const ear of sitEars) fur(ear);
	const marks = onAccent(s, () => {
		loop(s, body, 1.2);
		loop(s, head, 1.1);
		for (const ear of ears) loop(s, ear, 1);
		draw(s, [[9, 30], [11, 31], [13, 30]], 0.8);
		draw(s, [[15, 30], [17, 31], [19, 30]], 0.8);
		for (const x of [26, 32, 38]) draw(s, [[x, 21.5], [x + 1.5, 26]], 0.8);
		loop(s, sitBody, 1.2);
		loop(s, sitHead, 1.1);
		for (const ear of sitEars) loop(s, ear, 1);
		draw(s, [[70, 12.5], [73, 12.5]], 1);
		draw(s, [[77, 12.5], [80, 12.5]], 1);
		draw(s, [[73.5, 17], [75, 16.2], [76.5, 17]], 0.8);
		draw(s, [[71, 30], [71.5, 40]], 0.8);
		draw(s, [[79, 30], [78.5, 40]], 0.8);
		for (const y of [22, 26]) draw(s, [[66, y], [69, y + 0.5]], 0.7);
	});
	// The tails and the snore sit off the fur, in the page's own ink.
	draw(s, arc(27, 33, 19, 7, 0, 150, 14), 1.1);
	for (const [x, y] of [[40, 8], [45, 3]]) draw(s, [[x, y], [x + 3, y], [x, y + 3], [x + 3, y + 3]], 0.7);
	draw(s, [[84, 39], [92, 38], [95, 32], [93, 27]], 1.1);
	return finish(s, '0 0 100 40', [], marks);
}

write('lazy-chunks-pays-covers', covers());
write('lazy-chunks-pays-backs', backs());
write('lazy-chunks-pays-spines', spines());
write('lazy-chunks-pays-pages', pages());
write('lazy-chunks-pays-shop', shop());
write('lazy-chunks-pays-labels', labels());
write('lazy-chunks-pays-cat', cat());
