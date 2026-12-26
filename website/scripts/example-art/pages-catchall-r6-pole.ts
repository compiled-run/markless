// Stacking carved heads for the "one file for addresses of any length" round: one sprite of invented wooden animal heads, each with a resting face and a face for carrying a head on top, and the ground they stand on.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-catchall-r6-pole.ts
import { YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const WOOD = '#d4ab74';
const DEEP = '#b98a55';
const CREAM = '#fbf3e2';
const BEAVER = '#c98f63';

// Each head is drawn in a 100 x 82 cell, its flat bottom on y 82 and its flat top on y 2, so heads stack flush; cell i sits at x = 100 i.
const CELL = 100;
const TOP = 2;
const BOTTOM = 81;

let s: Sheet = sheet(1);
let ox = 0;
let out = '';

const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y] as P);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1.2) => draw(s, at(pts), w);
const ring = (pts: P[], w = 1.4) => loop(s, at(pts), w);
const hatchIn = (poly: P[], angle = -0.9, gap = 2) => shade(s, at(poly), angle, gap);

function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.6) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

/** The carved block every head is cut from; `bulge` pushes the sides out, a head squashed under another. */
function block(colour: string, bulge: number, extra: () => void) {
	const left: P[] = [[16, BOTTOM], [16 - bulge, 56], [16 - bulge * 1.1, 40], [16 - bulge, 24], [17, TOP + 4]];
	const right: P[] = left.map(([x, y]) => [100 - x, y] as P).reverse();
	const poly: P[] = [...left, [21, TOP], [79, TOP], ...right];
	piece(poly, colour, () => {
		hatchIn([[70, TOP + 3], [84 + bulge, 30], [84 + bulge, BOTTOM - 1], [70, BOTTOM - 1]], -1.2, 2.2);
		// Wood grain and the chisel's facets.
		ink([[24, 12], [26, 30], [23, 48]], 0.5);
		ink([[76, 60], [74, 72], [77, 78]], 0.5);
		ink([[20, BOTTOM - 6], [80, BOTTOM - 6]], 0.7);
		extra();
	});
}

const eye = (x: number, y: number, r = 5.5) => piece(ellipse(x, y, r, r * 1.05, 16), CREAM, () => {}, 1.1);
const pupil = (x: number, y: number, r = 2) => piece(ellipse(x, y, r, r, 10), '#2d2a24', () => {}, 0.6);
const shut = (x: number, y: number, up = false) => ink(arc(x, y, 6, 3.4, up ? 200 : 20, up ? 340 : 160, 8), 1.3);
const squeeze = (x: number, y: number, side: number) => ink([[x - side * 5, y - 4], [x + side * 3, y], [x - side * 5, y + 4]], 1.4);
const cheek = (x: number, y: number) => piece(ellipse(x, y, 5, 3.2, 12), '#f2a7a0', () => {}, 0.4);

// The bear: round ears carved into the top corners, a pale snout. At rest it dozes; with a head on it, it wakes with a start.
function bear(under: boolean) {
	block(WOOD, under ? 4 : 0, () => {});
	piece(ellipse(27, 14, 7, 6.5, 14), DEEP, () => ink(arc(27, 15, 3.6, 3, 200, 340, 6), 0.8), 1.3);
	piece(ellipse(73, 14, 7, 6.5, 14), DEEP, () => ink(arc(73, 15, 3.6, 3, 200, 340, 6), 0.8), 1.3);
	piece(ellipse(50, 56, 15, 11, 20), '#ecd3a8', () => {
		piece(ellipse(50, 50, 5, 3.4, 12), '#2d2a24', () => {}, 0.8);
		ink([[50, 53], [50, 58]], 1);
		if (under) piece(ellipse(50, 62, 3.4, 3.8, 12), '#8a3b30', () => {}, 1);
		else ink(arc(50, 58, 5, 3, 20, 160, 8), 1);
	}, 1.3);
	if (under) {
		eye(36, 34, 6.5);
		eye(64, 34, 6.5);
		pupil(36, 34, 1.8);
		pupil(64, 34, 1.8);
		ink([[28, 24], [36, 22]], 1.2);
		ink([[72, 24], [64, 22]], 1.2);
	} else {
		shut(36, 34);
		shut(64, 34);
		ink([[29, 27], [36, 26]], 1);
		ink([[71, 27], [64, 26]], 1);
	}
}

// The frog: two eyes bulging off the top. At rest it scowls; sat on, its cheeks puff and its tongue pops out.
function frog(under: boolean) {
	const lid = under ? 0 : 1;
	block(GREEN, under ? 5 : 0, () => {});
	for (const x of [32, 68]) {
		piece(ellipse(x, 20, 11, 10, 18), GREEN, () => {}, 1.5);
		if (under) squeeze(x, 21, x < 50 ? -1 : 1);
		else {
			eye(x, 21, 7);
			pupil(x, 23, 2.4);
			// Heavy lids: the top half painted over.
			piece([...arc(x, 21, 7.4, 7.6, 180, 360, 10)], GREEN, () => ink([[x - 7.4, 21], [x + 7.4, 21]], 1.3), 0.6 * lid);
		}
	}
	if (under) {
		cheek(24, 52);
		cheek(76, 52);
		piece([[44, 54], [56, 54], [57, 68], [50, 73], [43, 68]], '#e88a96', () => ink([[50, 57], [50, 68]], 0.7), 1.2);
		ink([[30, 52], [44, 55], [56, 55], [70, 52]], 1.6);
	} else {
		ink([[28, 58], [40, 53], [60, 53], [72, 58]], 1.7);
		ink([[42, 40], [46, 42]], 0.8);
		ink([[58, 40], [54, 42]], 0.8);
	}
}

// The bird: wings folded at its sides and a yellow beak. At rest it looks down its beak, pleased with itself; sat on, its beak flies open and its wings shoot up.
function bird(under: boolean) {
	const wing = (side: number) => {
		const x = side < 0 ? 16 : 84;
		const tip: P = under ? [x + side * 14, 18] : [x + side * 10, 70];
		piece([[x, 34], [x + side * 10, under ? 26 : 40], tip, [x + side * 2, 62]], '#5f8fbd', () => {
			ink([[x + side * 3, 44], [x + side * 8, under ? 30 : 58]], 0.7);
		}, 1.3);
	};
	wing(-1);
	wing(1);
	block(BLUE, under ? 4 : 0, () => {});
	// A tuft of three carved feathers on the crown.
	piece([[42, 13], [40, 5], [47, 10], [50, 4], [53, 10], [60, 5], [58, 13]], '#5f8fbd', () => {}, 1);
	if (under) {
		eye(36, 28, 7);
		eye(64, 28, 7);
		pupil(36, 28, 2.4);
		pupil(64, 28, 2.4);
		piece([[38, 44], [62, 44], [50, 54]], YELLOW, () => {}, 1.4);
		piece([[40, 58], [60, 58], [50, 70]], YELLOW, () => {}, 1.4);
		piece([[44, 53], [56, 53], [56, 58], [44, 58]], '#8a3b30', () => {}, 0.6);
	} else {
		eye(36, 30, 6.5);
		eye(64, 30, 6.5);
		pupil(40, 31, 2.2);
		pupil(68, 31, 2.2);
		piece([...arc(36, 30, 6.8, 7, 180, 360, 10)], BLUE, () => ink([[29, 30], [43, 30]], 1.3), 0.4);
		piece([...arc(64, 30, 6.8, 7, 180, 360, 10)], BLUE, () => ink([[57, 30], [71, 30]], 1.3), 0.4);
		piece([[38, 48], [64, 40], [60, 56]], YELLOW, () => ink([[43, 49], [62, 47]], 0.8), 1.4);
		ink(arc(50, 64, 6, 3, 30, 150, 6), 1);
	}
}

// The beaver: two big front teeth. At rest it grins nervously up at the sky; sat on, it clamps its teeth and its eyes squeeze shut.
function beaver(under: boolean) {
	block(BEAVER, under ? 4.5 : 0, () => {});
	piece(ellipse(25, 13, 5.5, 5, 12), '#a8714a', () => {}, 1.2);
	piece(ellipse(75, 13, 5.5, 5, 12), '#a8714a', () => {}, 1.2);
	piece(ellipse(50, 50, 17, 10, 20), '#e2b791', () => {
		piece(ellipse(50, 44, 5, 3.4, 12), '#2d2a24', () => {}, 0.8);
		for (const x of [30, 34, 66, 70]) ink([[x, 49], [x + (x < 50 ? -8 : 8), 47]], 0.5);
	}, 1.2);
	const tooth = (x: number) => piece(roundRect(x, 56, x + 7, under ? 64 : 70, 1.4), CREAM, () => {}, 1.2);
	tooth(43);
	tooth(50);
	if (under) {
		squeeze(36, 30, -1);
		squeeze(64, 30, 1);
		ink([[36, 66], [42, 64], [58, 64], [64, 66]], 1.4);
		cheek(28, 58);
		cheek(72, 58);
	} else {
		eye(37, 30, 6);
		eye(63, 30, 6);
		pupil(38, 26, 2);
		pupil(64, 26, 2);
		ink([[30, 20], [38, 22]], 1);
		ink([[70, 20], [62, 22]], 1);
		ink([[34, 60], [43, 58]], 1.2);
		ink([[66, 60], [57, 58]], 1.2);
	}
}

// A block nobody has carved yet, for any name the pole does not know.
function log() {
	block(WOOD, 0, () => {
		ring(ellipse(50, 42, 14, 12, 18), 0.8);
		ring(ellipse(50, 42, 7, 6, 14), 0.7);
		ink([[50, 42], [52, 44]], 0.8);
	});
}

{
	s = sheet(61601);
	const cells = [() => bear(false), () => bear(true), () => frog(false), () => frog(true), () => bird(false), () => bird(true), () => beaver(false), () => beaver(true), log];
	cells.forEach((paint, index) => {
		ox = index * CELL;
		const top = part(s, paint);
		out += top;
	});
	ox = 0;
	write('pages-catchall-r6-heads', finish(s, `0 0 ${CELL * cells.length} 82`, [], out));
}

// The ground, 200 x 150: a stump the pole stands on, a line of earth, a few chips of wood by the pile.
{
	s = sheet(61701);
	out = '';
	ox = 0;
	const GROUND = 142;
	draw(s, [[2, GROUND], [60, GROUND + 0.6], [130, GROUND - 0.4], [198, GROUND + 0.3]], 1.6);
	shade(s, box(4, GROUND + 1, 196, 149), -0.5, 3.2);
	for (const [x, y] of [[8, 141], [76, 141], [197, 141]] as P[]) draw(s, [[x - 3, y + 1], [x - 1, y - 5], [x, y + 1], [x + 2, y - 6], [x + 3, y + 1]], 0.8);
	out += part(s, () => {
		const stump: P[] = [[25, GROUND + 1], [27, 135], [65, 135], [67, GROUND + 1]];
		fill(stump, DEEP);
		ring(stump, 1.5);
		ring(ellipse(46, 135, 19, 2.6, 18), 1.1);
		ink([[33, 137], [34, 141]], 0.6);
		ink([[58, 137], [59, 141]], 0.6);
		for (const [x, y, r] of [[73, 140, 0.4], [120, 141, 2]] as [number, number, number][]) {
			const chip: P[] = [[x, y], [x + 4, y - 1.5 + r * 0.5], [x + 6, y + 0.5]];
			fill(chip, WOOD);
			ring(chip, 0.6);
		}
	});
	write('pages-catchall-r6-ground', finish(s, '0 0 200 150', [], out));
}
