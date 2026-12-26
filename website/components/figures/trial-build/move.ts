// "Move the line": an editor page with one real line, `let cart = state(0)`, among pen scribbles, and a terminal under it that says whether the build ran.
import { hatch, line, type P, pathOf } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';
import { cross, MONO, rect, scribble, strike, tick, washOver, windowSheet } from './sheet.ts';

export const VIEW = { w: 560, h: 448 } as const;
/** Code size, row pitch, left margin and one indent, in viewBox units. */
export const CODE = { size: 19, line: 20, pitch: 28, x: 58, indent: 28, first: 74 } as const;
const UNIT = CODE.size * MONO;
export const rowY = (i: number) => CODE.first + i * CODE.pitch;

/** Where the line can sit: its row and its indent. */
export const PLACES = {
	top: { row: 0, x: CODE.x },
	body: { row: 2, x: CODE.x + CODE.indent },
	handler: { row: 4, x: CODE.x + CODE.indent * 2 },
} as const;

export const ED = { x: 14, y: 8, w: 532, h: 306 } as const;
export const TERM = { x: 22, y: 330, w: 516, h: 100 } as const;
/** The terminal's command row and verdict row, and where the crossed-out earlier verdict sits. */
export const VERDICT = { x: TERM.x + 30, y: TERM.y + 80, size: 21, mark: 17, oldX: TERM.x + 300, oldY: TERM.y + 49, oldSize: 12, oldMark: 10 } as const;
export const LINE_TEXT = 'let cart = state(0)';
const LINE_W = LINE_TEXT.length * CODE.line * MONO;

/** One verdict at a given size: the mark, where its words start, and how wide they run. */
function verdictArt(size: number, mark: number, seed: number) {
	const gap = mark + size * 0.45;
	const stopped = 'build stopped'.length * size * MONO;
	const built = 'built'.length * size * MONO;
	return {
		cross: cross(mark, seed),
		tick: tick(mark * 1.1, seed + 2),
		textX: gap,
		tickX: built + size * 0.35,
		strikeStopped: strike(-3, gap + stopped + 2, -size * 0.32, seed + 4),
		strikeBuilt: strike(-3, built + size * 0.35 + mark * 1.15, -size * 0.32, seed + 5),
	};
}

export function drawing() {
	const ed = windowSheet(ED.x, ED.y, ED.w, ED.h, 'editor', 8101);
	const term = windowSheet(TERM.x, TERM.y, TERM.w, TERM.h, 'terminal', 8201);
	const r = rowY;
	const ind = (n: number) => CODE.x + CODE.indent * n;
	const end = (x: number, words: readonly number[]) => x + words.reduce((s, n) => s + n + 1, 0) * UNIT;
	const header = [6, 7, 8, 6] as const;
	const handler = [8, 5] as const;
	const markup = [7, 12, 4] as const;
	const guide = (x: number, y0: number, y1: number, seed: number) => line([[x, y0], [x + 0.4, y1]], { w: 0.5, seed, over: 0 });
	const big = verdictArt(VERDICT.size, VERDICT.mark, 8301);
	const small = verdictArt(VERDICT.oldSize, VERDICT.oldMark, 8311);
	const lift: P[] = rect(-8, -CODE.line - 2, LINE_W + 8, 9, 6, 8401, 0.8, 4);
	return {
		view: VIEW,
		spots: {
			code: CODE,
			verdict: VERDICT,
			places: { top: { x: PLACES.top.x, y: r(PLACES.top.row) }, body: { x: PLACES.body.x, y: r(PLACES.body.row) }, handler: { x: PLACES.handler.x, y: r(PLACES.handler.row) } },
			drag: { min: r(0) - 8, max: r(7) },
		},
		editor: ed,
		terminal: term,
		code: {
			scribbles:
				scribble(ind(0), r(1), header, 8502, UNIT) +
				scribble(ind(1), r(3), handler, 8503, UNIT) +
				scribble(ind(2), r(5), [4, 2, 1], 8504, UNIT) +
				scribble(ind(1), r(7), markup, 8505, UNIT),
			braces: [
				{ x: end(ind(0), header), y: r(1), t: '@{' },
				{ x: end(ind(1), handler), y: r(3), t: '{' },
				{ x: ind(1), y: r(6), t: '}' },
				{ x: ind(0), y: r(8), t: '}' },
			],
			gutter: { x: ED.x + 26, ys: Array.from({ length: 9 }, (_, i) => r(i)) as [number, number, number, number, number, number, number, number, number] },
			guides: guide(ind(0) + 5, r(1) + 9, r(8) - 20, 8510) + guide(ind(1) + 5, r(3) + 9, r(6) - 20, 8511),
			body: pathOf(rect(ind(0) - 8, r(1) + 9, ED.x + ED.w - 18, r(8) - 22, 6, 8520, 0.6, 6), true),
		},
		line: {
			width: LINE_W,
			wash: washOver(-6, -CODE.line - 1, LINE_W + 6, 7, 8601),
			lift: { shade: pathOf(rect(2, 3, LINE_W + 12, 14, 5, 8602, 0.8, 5), true), hatch: hatch(rect(2, 3, LINE_W + 12, 14, 5, 8603, 0.8, 5), -0.45, 2.6, 8604, { cluster: 4, skip: 0.35 }) },
			grab: pathOf(lift, true),
			caret: line([[-4, -CODE.line - 2], [-3.4, 6]], { w: 1.4, seed: 8605 }),
			hint: line([[LINE_W + 22, -16], [LINE_W + 26, 0], [LINE_W + 24, 18]], { w: 1.4, seed: 8606 }) + line([[LINE_W + 18, 10], [LINE_W + 24, 19], [LINE_W + 31, 11]], { w: 1.4, seed: 8607 }),
		},
		prompt: { x: TERM.x + 18, y: TERM.y + 49, cmd: scribble(TERM.x + 36, TERM.y + 49, [2, 5], 8701, 8.4) },
		big,
		small,
		wash: washOver(VERDICT.x - 8, VERDICT.y - VERDICT.size - 2, VERDICT.x + big.tickX + VERDICT.mark * 1.2 + 8, VERDICT.y + 8, 8801),
		pencil: ed.pencil + pencil([[ind(1) - 8, r(1) + 10], [ind(1) - 8, r(8) - 6]], 8901) + pencil([[TERM.x - 10, VERDICT.y + 6], [TERM.x + TERM.w + 20, VERDICT.y + 7]], 8902),
	};
}
