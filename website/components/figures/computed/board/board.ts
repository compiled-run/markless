// A hanging split-flap departures board with two rows, and a pink "+5" button beside each row.
import { ellipse, jitter, roundRect } from '../../ink/desk.ts';
import { hatch, line, outline, pathOf, r1, resample, stroke, wash } from '../../ink/ink.ts';
import type { P } from '../../ink/ink.ts';

export const WIDTH = 560;
export const HEIGHT = 214;
const BOARD = { x0: 16, y0: 34, x1: 446, y1: 196 };
const FLAP = { w: 34, h: 50, pitch: 39 };
const ROWS = [86, 152];
const DEST_X = 40;
const DUE_X = [252, 291, 344, 383];
const BUTTON = { x: 470, w: 74, h: 46 };

function boardArt() {
	const { x0, y0, x1, y1 } = BOARD;
	const frame = jitter(resample(roundRect(x0, y0, x1, y1, 10), 6, true), 9501, 0.9);
	const face = roundRect(x0 + 10, y0 + 10, x1 - 10, y1 - 10, 6);
	const lip: P[] = [[x0 + 4, y1 - 12], [x1 - 4, y1 - 12], [x1 - 4, y1], [x0 + 4, y1]];
	const hangers = [x0 + 64, x1 - 64].map((x, i) => line([[x, 0], [x + 0.5, y0]], { w: 1.4, seed: 9510 + i, over: 0.3 }) + outline(ellipse(x, y0 - 3, 5, 3, 12), { w: 1, seed: 9515 + i })).join('');
	const rail = ROWS.map((y, i) => line([[x0 + 16, y + FLAP.h / 2 + 8], [x1 - 16, y + FLAP.h / 2 + 8.5]], { w: 0.6, seed: 9520 + i, over: 0.4 })).join('');
	return {
		frame: pathOf(frame, true),
		face: pathOf(face, true),
		lip: hatch(lip, 0.25, 2, 9502, { cluster: 4, skip: 0.15, trim: 0.3 }),
		ink: outline(frame, { w: 2, heavy: 1.6, seed: 9503 }) + outline(face, { w: 0.8, seed: 9504 }) + hangers + rail,
		colon: ROWS.map((y) => [r1(DUE_X[1]! + FLAP.w + 9.5), r1(y)] as P),
	};
}

/** One flap: a card split across the middle, with a pin at each end of the split. */
function flapArt(x: number, y: number, seed: number) {
	const top = y - FLAP.h / 2;
	const card = jitter(resample(roundRect(x, top, x + FLAP.w, top + FLAP.h, 4), 4, true), seed, 0.6);
	const lower: P[] = [[x + 1, y + 1], [x + FLAP.w - 1, y + 1], [x + FLAP.w - 1, top + FLAP.h - 1], [x + 1, top + FLAP.h - 1]];
	return {
		paper: pathOf(card, true),
		shade: hatch(lower, 0.15, 2.6, seed + 1, { cluster: 3, skip: 0.35, trim: 0.5 }),
		ink:
			outline(card, { w: 1.1, heavy: 0.9, seed: seed + 2 }) +
			stroke([[x + 4, y], [x + FLAP.w - 4, y + 0.3]], { w: 0.9, seed: seed + 3, over: 0.1 }) +
			stroke([[x + 0.5, y - 2.5], [x + 0.5, y + 2.5]], { w: 1.4, seed: seed + 4, over: 0.1 }) +
			stroke([[x + FLAP.w - 0.5, y - 2.5], [x + FLAP.w - 0.5, y + 2.5]], { w: 1.4, seed: seed + 5, over: 0.1 }),
		x: r1(x + FLAP.w / 2),
		y: r1(y + 11),
		/** Where the flap hinges: the split line, which a turning flap folds about. */
		hinge: r1(y),
	};
}

function buttonArt(y: number, seed: number) {
	const { x, w, h } = BUTTON;
	const body = jitter(resample(roundRect(x, y - h / 2, x + w, y + h / 2, 12), 5, true), seed, 0.8);
	const side: P[] = [[x + 2, y + h / 2 - 8], [x + w - 2, y + h / 2 - 8], [x + w - 2, y + h / 2 + 5], [x + 2, y + h / 2 + 5]];
	return {
		paper: pathOf(body, true),
		wash: wash(body, seed + 1, 1.2, 2),
		side: pathOf(jitter(resample(roundRect(x, y - h / 2 + 6, x + w, y + h / 2 + 6, 12), 5, true), seed + 2, 0.6), true),
		sideHatch: hatch(side, 0.9, 2, seed + 3, { cluster: 3, skip: 0.2 }),
		ink: outline(body, { w: 1.5, heavy: 1.1, seed: seed + 4 }) + line(resample([[x + 1, y + h / 2 - 2], [x + 2, y + h / 2 + 5], [x + w / 2, y + h / 2 + 6.5], [x + w - 2, y + h / 2 + 5], [x + w - 1, y + h / 2 - 2]], 4), { w: 1.4, heavy: 1, seed: seed + 5 }),
		x: r1(x + w / 2),
		y: r1(y + 8),
	};
}

/** The rest-state hint in pencil: a short arrow pointing at the first button. */
function hintArt() {
	const [x, y] = [BUTTON.x + BUTTON.w / 2, ROWS[0]! - BUTTON.h / 2 - 6];
	const tip: P = [x + 4, y];
	return line(resample([[x + 36, y - 30], [x + 18, y - 22], [x + 8, y - 10], tip], 4), { w: 1.1, seed: 9601, over: 0.5 }) + stroke([[tip[0] - 2, tip[1] - 10], tip, [tip[0] + 9, tip[1] - 5]], { w: 1.1, seed: 9602, over: 0.4 });
}

const rowArt = (y: number, seed: number) => ({
	dest: [0, 1, 2, 3].map((i) => flapArt(DEST_X + i * FLAP.pitch, y, seed + i * 10)),
	due: DUE_X.map((x, i) => flapArt(x, y, seed + 50 + i * 10)),
	button: buttonArt(y, seed + 100),
	wash: wash(roundRect(DUE_X[0]! - 3, y - FLAP.h / 2 - 3, DUE_X[3]! + FLAP.w + 3, y + FLAP.h / 2 + 3, 6), seed + 120, 3, 5),
});

/** The whole figure, frozen into board.art.ts. */
export function drawing() {
	return { width: WIDTH, height: HEIGHT, board: boardArt(), york: rowArt(ROWS[0]!, 9700), hull: rowArt(ROWS[1]!, 9900), hint: hintArt() };
}
