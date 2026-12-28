// A card with a window cut like a pair of braces, over a stack of sheets: whatever a sheet says was written, its result shows through the braces.
import { jitter, roundRect } from '../ink/desk.ts';
import { clipTo, hatch, lengthOf, line, outline, type P, pathOf, r1, resample, stroke, wash } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';
import { SHEETS } from './model.ts';

export const WIDTH = 680;
export const TOP = -20;
export const HEIGHT = 370;
/** The fan variant stands every sheet higher than the one in front, so its drawing starts higher. */
export const FAN = { rise: 62, top: -200 };
export const CARD = { x0: 96, y0: 88, x1: 584, y1: 236 };
export const WINDOW = { x0: 314, y0: 118, x1: 546, y1: 206 };
export const SHEET = { x0: 292, y0: 16, x1: 568, y1: 290 };
export const CENTRE: P = [430, 162];
export const BASELINE = 180;
export const CONTROLS = { prev: { x: 138, y: 292 }, next: { x: 230, y: 292 }, hit: 88 };

function cubic(a: P, b: P, c: P, d: P, steps = 10): P[] {
	return Array.from({ length: steps + 1 }, (_, i) => {
		const t = i / steps;
		const s = 1 - t;
		return [s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0], s * s * s * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t * t * t * d[1]];
	});
}

const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const shift = (pts: P[], dx: number, dy: number): P[] => pts.map(([x, y]) => [x + dx, y + dy]);
const round = (pts: P[]): P[] => pts.map(([x, y]) => [r1(x), r1(y)]);

/** The left brace of the window, top to bottom; the right brace is its mirror. */
function leftBrace(): P[] {
	const { x0: L, y0: T, y1: B } = WINDOW;
	const M = (T + B) / 2;
	return [
		...cubic([L + 24, T], [L + 13, T], [L + 10, T + 6], [L + 10, T + 18]),
		...cubic([L + 10, T + 18], [L + 10, T + 24], [L + 10, M - 20], [L + 10, M - 14]).slice(1),
		...cubic([L + 10, M - 14], [L + 10, M - 4], [L + 3, M], [L - 6, M]).slice(1),
		...cubic([L - 6, M], [L + 3, M], [L + 10, M + 4], [L + 10, M + 14]).slice(1),
		...cubic([L + 10, M + 14], [L + 10, M + 20], [L + 10, B - 24], [L + 10, B - 18]).slice(1),
		...cubic([L + 10, B - 18], [L + 10, B - 6], [L + 13, B], [L + 24, B]).slice(1),
	];
}

function cardArt() {
	const { x0, y0, x1, y1 } = CARD;
	const outer = jitter(resample(roundRect(x0, y0, x1, y1, 10), 6, true), 7101, 1);
	const left = leftBrace();
	const right = left.map(([x, y]) => [WINDOW.x0 + WINDOW.x1 - x, y] as P);
	const window = resample([...right, ...left.slice().reverse()], 3, true);
	const cast = shift(outer, 7, 9);
	const seen = [
		clipTo(cast, rect(x1 - 2, y0, x1 + 20, y1 + 20)),
		clipTo(cast, rect(x0, y1 - 2, x1 + 20, y1 + 20)),
		clipTo(window, rect(WINDOW.x0 - 10, WINDOW.y0 - 2, WINDOW.x1 + 10, WINDOW.y0 + 10)),
		clipTo(window, rect(WINDOW.x0 - 10, WINDOW.y0, WINDOW.x0 + 18, WINDOW.y1)),
	];
	const bottomBand: P[] = [[x0 + 12, y1 - 16], [x1 - 6, y1 - 18], [x1 - 6, y1 - 4], [x0 + 12, y1 - 3]];
	const rightBand: P[] = [[x1 - 16, y0 + 10], [x1 - 4, y0 + 10], [x1 - 4, y1 - 18], [x1 - 15, y1 - 18]];
	return {
		paper: pathOf(outer, true) + pathOf(window, true),
		shadow: pathOf(cast, true) + pathOf(shift(window, 7, 9), true),
		shadowHatch: seen.map((poly, i) => hatch(poly, -0.5, 2.4, 7102 + i, { cluster: 5, skip: 0.3, trim: 0.4 })).join(''),
		tone: hatch(bottomBand, 0.9, 3.2, 7110, { cluster: 4, skip: 0.4, trim: 0.5 }) + hatch(rightBand, 0.95, 3.4, 7111, { cluster: 4, skip: 0.45, trim: 0.5 }),
		ink: outline(outer, { w: 2, heavy: 1.7, seed: 7105, centre: [(x0 + x1) / 2, (y0 + y1) / 2] }),
		cut:
			line(cubic([WINDOW.x0 + 24, WINDOW.y0], [400, WINDOW.y0 - 1], [460, WINDOW.y0 + 1], [WINDOW.x1 - 24, WINDOW.y0]), { w: 1, seed: 7106, over: 0 }) +
			line(cubic([WINDOW.x0 + 24, WINDOW.y1], [400, WINDOW.y1 + 1], [460, WINDOW.y1 - 1], [WINDOW.x1 - 24, WINDOW.y1]), { w: 1.3, heavy: 0.6, seed: 7107, over: 0 }),
		braces:
			line(left, { w: 4.2, heavy: 1.2, seed: 7108, over: 0.4, centre: CENTRE }) +
			line(right, { w: 4.2, heavy: 1.6, seed: 7109, over: 0.4, centre: CENTRE }) +
			line(shift(left, 1.4, 0.6), { w: 1.2, seed: 7112, over: 0 }) +
			line(shift(right, -1.2, 0.6), { w: 1.2, seed: 7113, over: 0 }),
		word: { x: x0 + 34, y: BASELINE },
	};
}

/** One sheet of paper, shared by every place in the pile; CSS sets each place's offset and tilt. */
function paperArt() {
	const { x0, y0, x1, y1 } = SHEET;
	const paper = jitter(resample(roundRect(x0, y0, x1, y1, 3), 9, true), 7200, 0.9);
	const cast = shift(paper, 6, 8);
	const peeks = [clipTo(cast, rect(0, TOP, WIDTH, CARD.y0 + 2)), clipTo(cast, rect(0, CARD.y1 - 2, WIDTH, TOP + HEIGHT))];
	const rows = [40, 62, 84, 134, 156, 178, 200, 244, 266];
	return {
		shadow: pathOf(cast, true),
		shadowHatch: peeks.map((poly, i) => hatch(poly, -0.5, 2.6, 7204 + i, { cluster: 5, skip: 0.35, trim: 0.5 })).join(''),
		paper: pathOf(paper, true),
		rules: rows.map((y, i) => pathOf(round(jitter([[x0 + 14, y], [(x0 + x1) / 2, y + 0.6], [x1 - 12, y]], 7210 + i, 0.8)))).join(''),
		ink: outline(paper, { w: 1.6, heavy: 1.3, seed: 7206, centre: CENTRE }),
	};
}

/** What one sheet says: the expression at its top and its result, with the wash behind the result. */
function contentArt(slot: number) {
	const { x0, y0 } = SHEET;
	const seed = 7300 + slot * 10;
	const { lines, result } = SHEETS[slot]!;
	const half = Math.max(result.length * 15 + 14, 34);
	const spot: P[] = [[CENTRE[0] - half, 140], [CENTRE[0] + half, 138], [CENTRE[0] + half + 2, 194], [CENTRE[0] - half - 1, 196]];
	return {
		wash: wash(spot, seed, 1.4, 3),
		washPool: wash(round(spot.map(([x, y]) => [CENTRE[0] + 8 + (x - CENTRE[0] - 8) * 0.55, 176 + (y - 176) * 0.55] as P)), seed + 1, 0.6, 2),
		result,
		lines: [0, 1].map((i): { text: string; x: number; y: number } => ({ text: lines[i] ?? '', x: x0 + 16, y: lines.length === 1 ? y0 + 44 : y0 + 32 + i * 26 })),
		strike: strikeArt(lines, result, seed + 5),
	};
}

/** Pen strokes that cross out a sheet's expression and result, left to right, with their length for drawing them on. */
function strikeArt(lines: readonly string[], result: string, seed: number) {
	const { x0, y0 } = SHEET;
	const runs: P[][] = lines.map((text, i) => {
		const y = (lines.length === 1 ? y0 + 44 : y0 + 32 + i * 26) - 7;
		return [[x0 + 12, y + 2], [x0 + 18 + text.length * 12, y - 2]];
	});
	const half = result.length * 15 + 8;
	runs.push([[CENTRE[0] - half, BASELINE - 12], [CENTRE[0] + half, BASELINE - 22]]);
	const pts = runs.map((run, i) => round(jitter(resample(run, 6), seed + i, 1.2)));
	return { d: pts.map((run) => pathOf(run)).join(''), length: Math.ceil(pts.reduce((sum, run) => sum + lengthOf(run), 0)) };
}

/** The spiral binding along the top of the pile, drawn only for the page-flip variant. */
function ringsArt() {
	const out: string[] = [];
	for (let i = 0; i < 10; i++) {
		const x = SHEET.x0 + 22 + i * 26;
		out.push(outline(jitter(resample([[x - 3, SHEET.y0 + 8], [x - 5, SHEET.y0 - 2], [x, SHEET.y0 - 10], [x + 5, SHEET.y0 - 2], [x + 3, SHEET.y0 + 8]], 2), 7500 + i, 0.4), { w: 1.4, heavy: 0.6, seed: 7520 + i }, false));
	}
	return out.join('');
}

/** The plan page's hand-drawn arrow, scaled into a control; `-1` mirrors it to point back. */
function arrowArt(cx: number, cy: number, facing: 1 | -1, seed: number) {
	const k = 1.5;
	const at = ([x, y]: P): P => [cx + facing * (x - 19) * k, cy + (y - 12) * k];
	const shaft = cubic([2, 12], [12, 9], [22, 14], [35, 12], 14).map(at);
	const head = ([[27, 5], [36, 12], [28, 19]] as P[]).map(at);
	const h = CONTROLS.hit / 2;
	return {
		ink: stroke(shaft, { w: 2.8, heavy: 0.6, seed, over: 0.3 }) + stroke(head, { w: 2.6, heavy: 0.6, seed: seed + 1, over: 0.2 }),
		hit: { x: cx - h, y: cy - h, size: CONTROLS.hit },
	};
}

function pencilArt() {
	return pencil([[CARD.x0 - 30, CARD.y0], [CARD.x1 + 34, CARD.y0]], 7301) + pencil([[CARD.x0 - 22, CARD.y1], [CARD.x1 + 28, CARD.y1]], 7302);
}

/** The whole figure, frozen into stencil.art.ts. */
export function drawing() {
	return {
		top: TOP,
		width: WIDTH,
		height: HEIGHT,
		fan: FAN,
		rings: ringsArt(),
		pencil: pencilArt(),
		card: cardArt(),
		paper: paperArt(),
		sheets: SHEETS.map((_, slot) => contentArt(slot)),
		peek: { x: SHEET.x0, y: SHEET.y0 - 20, w: SHEET.x1 - SHEET.x0 + 22, h: SHEET.y1 - SHEET.y0 + 26 },
		prev: arrowArt(CONTROLS.prev.x, CONTROLS.prev.y, -1, 7401),
		next: arrowArt(CONTROLS.next.x, CONTROLS.next.y, 1, 7411),
		centre: { x: CENTRE[0], y: BASELINE },
	};
}
