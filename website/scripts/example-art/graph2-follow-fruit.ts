// The paint-by-numbers fruit bowl for The state graph "a change updates only the parts that show it": the card with its printed outlines and numbers, each fruit's paint, and the strip of three numbered pots.
// Run from website/: node --experimental-strip-types scripts/example-art/graph2-follow-fruit.ts
import { arc, dab, draw, loop, shade, sheet, write } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

const RED = '#e07a6a';
const YELLOW = '#f2cf5b';
const PURPLE = '#b49ad8';
const LEAF = '#8fc07a';
const PLASTIC = '#f4f1ea';

// The card is the box 44 32 192 106; the pots stand in a row under it.
export const SCENE = '44 32 192 106';
export const BOX = {
	grapes: [56, 44, 40, 50],
	lemon: [92, 66, 30, 26],
	apple: [118, 52, 34, 40],
	plum: [150, 62, 28, 32],
	banana: [84, 40, 74, 30],
	cherries: [182, 76, 40, 54],
} as const;

const view = (name: keyof typeof BOX) => BOX[name].join(' ');

// A digit as one or two pen strokes, drawn 5 wide and 7 tall from its top-left corner.
function digit(s: Sheet, n: 1 | 2 | 3, x: number, y: number) {
	const at = (pts: P[]): P[] => pts.map(([dx, dy]) => [x + dx, y + dy]);
	if (n === 1) draw(s, at([[1, 1.5], [3, 0], [3, 7]]), 0.8);
	if (n === 2) draw(s, at([[0.3, 1.6], [1.8, 0.1], [3.6, 0.2], [4.6, 1.6], [4, 3.4], [0.2, 7], [5, 7]]), 0.8);
	if (n === 3) draw(s, at([[0.3, 1], [2, 0], [4.2, 0.5], [4.4, 2.4], [2.2, 3.4], [4.6, 4.4], [4.4, 6.4], [2.2, 7.1], [0.2, 6]]), 0.8);
}

interface Fruit {
	seed: number;
	/** The outline both the card and the paint draw, stroke for stroke. */
	lines: (s: Sheet) => void;
	/** What the paint covers. */
	areas: P[][];
	/** The printed number and where it sits. */
	number: [1 | 2 | 3, number, number];
	/** Shading and stalks drawn only once it is painted. */
	finish?: (s: Sheet) => void;
}

const grapeCentres: P[] = [[64, 54], [74, 52], [84, 54], [69, 63], [79, 63], [89, 63], [74, 72], [84, 72], [79, 81]];
const lemon = ellipse(107, 80, 13, 9, 36).map(([x, y]) => [x, y + (x - 107) * -0.08] as P);
const apple: P[] = [...arc(135, 76, 15, 14, -70, 250, 40)].map(([x, y]) => [x, y + (Math.abs(x - 135) < 4 ? 2 : 0)] as P);
const plum = ellipse(164, 79, 11, 13, 36);
// A banana: a curve that is thick in the middle and comes to a point at each end.
const bananaAt = (side: number): P[] =>
	Array.from({ length: 25 }, (_, i) => {
		const u = i / 24;
		const a = ((228 + u * 88) * Math.PI) / 180;
		const r = 44 + side * (1 + Math.sin(Math.PI * u) * 5.5);
		return [123 + Math.cos(a) * r, 96 + Math.sin(a) * r] as P;
	});
const bananaOuter = bananaAt(1);
const bananaInner = bananaAt(-1).reverse();
const cherryA = ellipse(193, 117, 7.5, 7.5, 24);
const cherryB = ellipse(210, 120, 7.5, 7.5, 24);

const FRUIT: Record<keyof typeof BOX, Fruit> = {
	grapes: {
		seed: 8101,
		lines: (s) => {
			for (const [x, y] of grapeCentres) loop(s, ellipse(x, y, 5.4, 5.6, 18), 1.2);
			draw(s, [[74, 47], [76, 44], [80, 46]], 1.2);
		},
		areas: grapeCentres.map(([x, y]) => ellipse(x, y, 5.4, 5.6, 18)),
		number: [3, 77, 59],
		finish: (s) => {
			for (const [x, y] of grapeCentres) draw(s, arc(x, y, 3.6, 3.8, 200, 250, 4), 0.7);
		},
	},
	lemon: {
		seed: 8131,
		lines: (s) => {
			loop(s, lemon, 1.4);
			draw(s, [[93, 79], [94.5, 78]], 1.2);
			draw(s, [[120, 81], [121.5, 82]], 1.2);
		},
		areas: [lemon],
		number: [2, 105, 76],
		finish: (s) => shade(s, [...arc(107, 80, 13, 9, 20, 160, 10), ...arc(107, 76, 11, 6, 160, 20, 10)], -0.9, 1.8),
	},
	apple: {
		seed: 8161,
		lines: (s) => {
			loop(s, apple, 1.5);
			draw(s, [[135, 64], [136, 60], [138, 59]], 1.3);
			loop(s, [[138, 59], [143, 55], [149, 56], [143, 61]], 1.1);
		},
		areas: [apple],
		number: [1, 132, 72],
		finish: (s) => {
			draw(s, arc(135, 76, 10, 9, 200, 240, 6), 0.8);
			shade(s, [...arc(135, 76, 15, 14, 10, 120, 10), ...arc(135, 76, 10, 9, 120, 10, 10)], -0.9, 1.8);
		},
	},
	plum: {
		seed: 8191,
		lines: (s) => {
			loop(s, plum, 1.4);
			draw(s, arc(170, 79, 10, 12, 190, 250, 8), 0.9);
		},
		areas: [plum],
		number: [3, 161, 76],
		finish: (s) => shade(s, [...arc(164, 79, 11, 13, 20, 140, 10), ...arc(164, 79, 7, 9, 140, 20, 10)], -0.9, 1.8),
	},
	banana: {
		seed: 8221,
		lines: (s) => {
			loop(s, [...bananaOuter, ...bananaInner], 1.4);
			draw(s, [[90, 63], [87, 66], [88, 68]], 1.6);
			draw(s, arc(123, 96, 44, 44, 240, 296, 14), 0.7);
		},
		areas: [[...bananaOuter, ...bananaInner]],
		number: [2, 121, 50],
		finish: (s) => shade(s, [...arc(123, 96, 44, 44, 236, 300, 12), ...arc(123, 96, 39.5, 39.5, 300, 236, 12)], -0.9, 1.6),
	},
	cherries: {
		seed: 8251,
		lines: (s) => {
			loop(s, cherryA, 1.4);
			loop(s, cherryB, 1.4);
			draw(s, [[193, 110], [196, 96], [202, 84]], 1.1);
			draw(s, [[210, 113], [206, 97], [202, 84]], 1.1);
			loop(s, [[202, 84], [208, 79], [216, 79], [211, 85]], 1.1);
		},
		areas: [cherryA, cherryB],
		number: [1, 191, 114],
		finish: (s) => {
			draw(s, arc(193, 117, 4.5, 4.5, 200, 250, 5), 0.7);
			draw(s, arc(210, 120, 4.5, 4.5, 200, 250, 5), 0.7);
		},
	},
};

// The card: a board with every fruit's outline and number printed on it, and the bowl, which no number names.
function card(): string {
	const s = sheet(8001);
	const board = roundRect(48, 36, 232, 134, 3);
	const marks = '';
	loop(s, board, 1.6);
	shade(s, [[232, 40], [235, 42], [235, 137], [52, 137], [50, 134], [232, 134]], -0.9, 1.6);
	// The bowl: the front of its rim, its body and its foot.
	draw(s, arc(118, 92, 66, 7, 0, 180, 28), 1.4);
	draw(s, arc(118, 92, 66, 7, 180, 236, 8), 1.2);
	draw(s, arc(118, 92, 66, 7, 304, 360, 8), 1.2);
	draw(s, arc(118, 94, 64, 28, 0, 180, 30), 1.5);
	loop(s, [[102, 121], [134, 121], [138, 128], [98, 128]], 1.3);
	for (const fruit of Object.values(FRUIT)) {
		s.seed = fruit.seed;
		fruit.lines(s);
		const [n, x, y] = fruit.number;
		digit(s, n, x, y);
	}
	return finish(s, SCENE, [board], marks);
}

// What sits on a fruit's paint in dark ink: its outline, shading and leaf. The paint itself is the page's colour, cut to the fruit's shape.
function lines(name: keyof typeof BOX): string {
	const fruit = FRUIT[name];
	const s = sheet(fruit.seed);
	const outline = onAccent(s, () => fruit.lines(s));
	const extra = onAccent(s, () => fruit.finish?.(s));
	if (name === 'apple' || name === 'cherries')
		dab(s, name === 'apple' ? [[138, 59], [143, 55], [149, 56], [143, 61]] : [[202, 84], [208, 79], [216, 79], [211, 85]], LEAF);
	return finish(s, view(name), [], outline + extra);
}

function shape(name: keyof typeof BOX): string {
	const fruit = FRUIT[name];
	const paths = fruit.areas.map((area, k) => `<path d="${wash(area, fruit.seed + k, 1.2, 1.6)}"/>`).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view(name)}">${paths}</svg>`;
}

// Each fruit's drawing in its own cell of one strip, left to right in BOX order; CELL is each cell's left edge.
export const CELL = Object.fromEntries(
	Object.entries(BOX).map(([name], k, all) => [name, all.slice(0, k).reduce((x, [, box]) => x + box[2] + 2, 0)]),
) as Record<keyof typeof BOX, number>;
const SPRITE = [Object.values(BOX).reduce((x, box) => x + box[2] + 2, 0), Math.max(...Object.values(BOX).map((box) => box[3]))];

function sprite(draw: (name: keyof typeof BOX) => string): string {
	const cells = (Object.keys(BOX) as (keyof typeof BOX)[]).map((name) => {
		const [, , w, h] = BOX[name];
		return draw(name).replace(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/, `<svg x="${CELL[name]}" y="0" width="${w}" height="${h}"`);
	});
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SPRITE[0]} ${SPRITE[1]}">${cells.join('')}</svg>`;
}

// One open pot of the strip, seen from the front and a little above: its paint showing, its number on the side.
export const POT = { width: 40, height: 40 };

function pot(n: 1 | 2 | 3, colour: string): string {
	const s = sheet(8401 + n * 17);
	const [cx, top, rx, ry, height] = [20, 13, 15, 5, 22];
	const body: P[] = [...arc(cx, top, rx, ry, 180, 360, 20), ...arc(cx, top + height, rx - 1, ry, 0, 180, 20)];
	const surface = ellipse(cx, top, rx - 2, ry - 1.4, 28);
	const marks = onAccent(s, () => {
		dab(s, body, PLASTIC);
		dab(s, surface, colour);
		loop(s, [...arc(cx, top, rx, ry, 180, 360, 20), ...arc(cx, top + height, rx - 1, ry, 0, 180, 20)], 1.5);
		loop(s, ellipse(cx, top, rx, ry, 30), 1.2);
		loop(s, surface, 0.9);
		shade(s, [...arc(cx, top, rx, ry, 20, 90, 8), ...arc(cx, top + height, rx - 1, ry, 90, 20, 8)], -0.9, 1.7);
		digit(s, n, cx - 2.5, top + 9);
	});
	return finish(s, `0 0 ${POT.width} ${POT.height}`, [body], marks);
}

write('graph2-fruit-card', card());
write('graph2-fruit-lines', sprite(lines));
write('graph2-fruit-shapes', sprite(shape));
console.log('cells', CELL, 'sprite', SPRITE);
write('graph2-fruit-pot-1', pot(1, RED));
write('graph2-fruit-pot-2', pot(2, YELLOW));
write('graph2-fruit-pot-3', pot(3, PURPLE));
