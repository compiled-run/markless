// A two-deck car park seen side on, and the "free" sign on a post beside it, one count level with each deck.
import { ellipse, jitter, roundRect } from '../../ink/desk.ts';
import { hatch, line, outline, pathOf, r1, resample, stroke, wash } from '../../ink/ink.ts';
import type { P } from '../../ink/ink.ts';
import { BAYS } from './model.ts';

export const WIDTH = 560;
export const HEIGHT = 236;
const GROUND = 218;
const LEFT = 178;
const RIGHT = 548;
const SLAB = 12;
/** Each deck's floor and the slab over it. */
const DECKS = { upper: { floor: 118, ceiling: 38 }, lower: { floor: GROUND - 8, ceiling: 118 + SLAB } } as const;
const BAY_W = (RIGHT - LEFT - 16) / BAYS;
const SIGN = { x0: 22, x1: 142, y0: 4, y1: 206 };

function buildingArt() {
	const slab = (y: number, seed: number) => {
		const pts = jitter(resample([[LEFT - 6, y], [RIGHT + 4, y], [RIGHT + 4, y + SLAB], [LEFT - 6, y + SLAB]], 6, true), seed, 0.7);
		return { paper: pathOf(pts, true), hatch: hatch(pts, 0.35, 2.4, seed + 1, { cluster: 4, skip: 0.3, trim: 0.4 }), ink: outline(pts, { w: 1.6, heavy: 1.2, seed: seed + 2 }) };
	};
	const roof = slab(DECKS.upper.ceiling - SLAB, 9601);
	const middle = slab(DECKS.upper.floor, 9605);
	const base = slab(DECKS.lower.floor, 9609);
	const pillars = [LEFT + 2, RIGHT - 10].flatMap((x, i) =>
		[DECKS.upper, DECKS.lower].map((deck, j) => {
			const pts: P[] = [[x, deck.ceiling], [x + 8, deck.ceiling], [x + 8, deck.floor], [x, deck.floor]];
			return { paper: pathOf(pts, true), ink: outline(pts, { w: 1.2, heavy: 1, seed: 9620 + i * 4 + j }), hatch: hatch(pts, 1.4, 2, 9640 + i * 4 + j, { cluster: 3 }) };
		}),
	);
	const ground = line(resample([[8, GROUND + 4], [WIDTH / 2, GROUND + 4.6], [WIDTH - 8, GROUND + 3.6]], 10), { w: 1.3, heavy: 0.6, seed: 9650, over: 1 });
	return {
		slabs: [roof, middle, base].map((s) => s.paper).join('') + pillars.map((p) => p.paper).join(''),
		hatch: [roof, middle, base].map((s) => s.hatch).join('') + pillars.map((p) => p.hatch).join(''),
		ink: [roof, middle, base].map((s) => s.ink).join('') + pillars.map((p) => p.ink).join('') + ground,
	};
}

/** A small hatchback, side on, facing right, its wheels on `floor`. */
function carArt(x: number, floor: number, seed: number) {
	const y = floor - 6;
	const body: P[] = [[x, y], [x, y - 14], [x + 6, y - 18], [x + 18, y - 20], [x + 26, y - 34], [x + 52, y - 35], [x + 62, y - 22], [x + 74, y - 18], [x + 78, y - 12], [x + 78, y]];
	const pts = jitter(resample(body, 4, true), seed, 0.6);
	const windows: P[][] = [
		[[x + 23, y - 21], [x + 29, y - 31], [x + 39, y - 31], [x + 39, y - 21]],
		[[x + 43, y - 21], [x + 43, y - 31], [x + 51, y - 31], [x + 58, y - 21]],
	];
	const wheels = [x + 16, x + 62].map((cx) => ellipse(cx, y, 8, 8, 18));
	return {
		paper: pathOf(pts, true),
		windows: windows.map((w) => pathOf(w, true)).join(''),
		hatch: hatch([[x + 1, y - 8], [x + 77, y - 8], [x + 77, y], [x + 1, y]], 0.2, 2, seed + 1, { cluster: 3, skip: 0.2 }),
		wheels: wheels.map((w) => pathOf(w, true)).join(''),
		ink:
			outline(pts, { w: 1.4, heavy: 1.1, seed: seed + 2 }) +
			windows.map((w, i) => outline(w, { w: 0.8, seed: seed + 3 + i })).join('') +
			wheels.map((w, i) => outline(w, { w: 1.2, heavy: 0.8, seed: seed + 6 + i }) + outline(ellipse(x + (i ? 62 : 16), y, 3, 3, 10), { w: 0.6, seed: seed + 8 + i })).join('') +
			stroke([[x + 41, y - 20], [x + 41, y - 4]], { w: 0.6, seed: seed + 10, over: 0.2 }),
	};
}

/** Each bay on a deck: its car, its painted pink markings and the area a press lands on. */
function baysArt(deck: 'upper' | 'lower', seed: number) {
	const { floor, ceiling } = DECKS[deck];
	return Array.from({ length: BAYS }, (_, i) => {
		const x = LEFT + 12 + i * BAY_W;
		const mark = (mx: number, k: number) => stroke([[mx, floor - 1], [mx + 10, floor + 0.5]], { w: 2.2, seed: seed + i * 20 + k, over: 0.3 });
		return {
			car: carArt(x + (BAY_W - 78) / 2, floor, seed + i * 20 + 5),
			paint: mark(x + 2, 0) + mark(x + BAY_W - 14, 1),
			hit: { x: r1(x), y: r1(ceiling + 4), w: r1(BAY_W - 2), h: r1(floor - ceiling - 2) },
		};
	});
}

function signArt() {
	const { x0, x1, y0, y1 } = SIGN;
	const board = jitter(resample(roundRect(x0, y0, x1, y1, 8), 6, true), 9701, 0.8);
	const post: P[] = [[(x0 + x1) / 2 - 5, y1], [(x0 + x1) / 2 + 5, y1], [(x0 + x1) / 2 + 5, GROUND + 4], [(x0 + x1) / 2 - 5, GROUND + 4]];
	const rule = (y: number, s: number) => line([[x0 + 12, y], [x1 - 12, y + 0.4]], { w: 0.7, seed: s, over: 0.4 });
	const centre = (x0 + x1) / 2;
	const row = (deck: 'upper' | 'lower', s: number) => {
		const y = (DECKS[deck].floor + DECKS[deck].ceiling) / 2;
		return {
			x: r1(centre - 6),
			y: r1(y + 17),
			wash: wash(roundRect(centre - 30, y - 22, centre + 18, y + 24, 6), s, 2.5, 3.5),
			wasX: r1(centre + 34),
			wasY: r1(y + 2),
			strike: stroke([[centre + 22, y - 6], [centre + 47, y - 12]], { w: 1.8, seed: s + 1, over: 0.6 }),
		};
	};
	return {
		board: pathOf(board, true),
		post: pathOf(post, true),
		postHatch: hatch(post, 1.3, 2, 9702, { cluster: 3 }),
		ink: outline(board, { w: 1.8, heavy: 1.4, seed: 9703 }) + outline(post, { w: 1.2, heavy: 1, seed: 9704 }) + rule(DECKS.upper.floor + SLAB / 2, 9705),
		head: { x: r1(centre), y: r1(y0 + 4) },
		upper: row('upper', 9710),
		lower: row('lower', 9720),
	};
}

/** The rest-state hint in pencil: a car sketched loosely into the first empty bay upstairs. */
function hintArt() {
	const x = LEFT + 12 + BAY_W + (BAY_W - 78) / 2;
	const y = DECKS.upper.floor - 6;
	const body: P[] = [[x, y], [x, y - 14], [x + 6, y - 18], [x + 18, y - 20], [x + 26, y - 34], [x + 52, y - 35], [x + 62, y - 22], [x + 74, y - 18], [x + 78, y - 12], [x + 78, y]];
	const wheels = [x + 16, x + 62].map((cx) => ellipse(cx, y, 8, 8, 16));
	return [9801, 9802].map((s, i) => pathOf(jitter(resample(body, 5 + i * 2, true), s, 1.2 + i * 0.6), true)).join('') + wheels.map((w, i) => pathOf(jitter(resample(w, 3, true), 9805 + i, 0.8), true)).join('');
}

/** The whole figure, frozen into carpark.art.ts. */
export function drawing() {
	return { width: WIDTH, height: HEIGHT, building: buildingArt(), upper: baysArt('upper', 9100), lower: baysArt('lower', 9300), sign: signArt(), hint: hintArt() };
}
