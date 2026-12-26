// "The squiggle": an editor page with two real lines among pen scribbles, each mistake underlined in red, and a terminal counting what is left.
import { jitter } from '../ink/desk.ts';
import { line, type P, pathOf } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';
import { MISTAKES } from './squiggle-model.ts';
import { cross, MONO, rect, scribble, squiggle, strike, tick, washOver, windowSheet } from './sheet.ts';

export const VIEW = { w: 560, h: 372 } as const;
const CODE = { size: 18, pitch: 34, x: 58, indent: 28, first: 82 } as const;
const UNIT = CODE.size * MONO;
const r = (i: number) => CODE.first + i * CODE.pitch;
const ED = { x: 14, y: 8, w: 532, h: 230 } as const;
const TERM = { x: 22, y: 254, w: 516, h: 100 } as const;
const V = { x: TERM.x + 30, y: TERM.y + 80, size: 21, mark: 17, oldX: TERM.x + 300, oldY: TERM.y + 49, oldSize: 12, oldMark: 10 } as const;

const WORDS = { two: '2 mistakes', one: '1 mistake' } as const;

function verdicts(size: number, mark: number, seed: number) {
	const gap = mark + size * 0.45;
	const width = (t: string) => t.length * size * MONO;
	const built = width('built');
	return {
		cross: cross(mark, seed),
		tick: tick(mark * 1.1, seed + 2),
		textX: gap,
		tickX: built + size * 0.35,
		strikes: {
			two: strike(-3, gap + width(WORDS.two) + 2, -size * 0.32, seed + 4),
			one: strike(-3, gap + width(WORDS.one) + 2, -size * 0.32, seed + 5),
			built: strike(-3, built + size * 0.35 + mark * 1.15, -size * 0.32, seed + 6),
		},
	};
}

/** One mistake's line: where its shared start and its rewritten end sit, the squiggle under the end, the eraser's rub, and the washes. */
function codeLine(i: 0 | 1, seed: number) {
	const m = MISTAKES[i];
	const x = CODE.x + CODE.indent;
	const y = r(i + 1);
	const tailX = x + m.prefix.length * UNIT;
	const wrongEnd = tailX + m.wrong.length * UNIT;
	const rightEnd = tailX + m.right.length * UNIT;
	const from = i === 0 ? x + 4 * UNIT : tailX;
	const rub: P[] = [];
	for (let k = 0; k <= 7; k++) rub.push([from - 4 + ((wrongEnd - from + 8) * k) / 7, y + (k % 2 === 0 ? 1 : 9)]);
	return {
		x,
		y,
		tailX,
		squiggle: squiggle(from, wrongEnd - 2, y + 6),
		rub: line(jitter(rub, seed, 1.2), { w: 3.2, seed: seed + 1, over: 1 }),
		fixWash: washOver(tailX - 4, y - CODE.size - 2, rightEnd + 4, y + 7, seed + 2),
		press: washOver(x - 8, y - CODE.size - 3, Math.max(wrongEnd, rightEnd) + 8, y + 9, seed + 6),
		grab: pathOf(rect(x - 10, y - CODE.size - 6, ED.x + ED.w - 16, y + 11, 4, seed + 10, 0.4, 6), true),
	};
}

export function drawing() {
	const ed = windowSheet(ED.x, ED.y, ED.w, ED.h, 'editor', 10101);
	const term = windowSheet(TERM.x, TERM.y, TERM.w, TERM.h, 'terminal', 10201);
	const header = [6, 7, 8, 6] as const;
	const end = CODE.x + header.reduce((s, n) => s + n + 1, 0) * UNIT;
	const big = verdicts(V.size, V.mark, 10301);
	return {
		view: VIEW,
		marks: { verdict: V, code: { size: CODE.size } },
		editor: ed,
		terminal: term,
		code: {
			scribbles: scribble(CODE.x, r(0), header, 10501, UNIT) + scribble(CODE.x + CODE.indent, r(3), [7, 8], 10502, UNIT),
			braces: [
				{ x: end, y: r(0), t: '@{' },
				{ x: CODE.x + CODE.indent + 17 * UNIT, y: r(3), t: 'n++' },
				{ x: CODE.x, y: r(4), t: '}' },
			],
			guide: line([[CODE.x + 5, r(0) + 10], [CODE.x + 5.4, r(4) - 22]], { w: 0.5, seed: 10503, over: 0 }),
		},
		lines: [codeLine(0, 10601), codeLine(1, 10621)] as const,
		prompt: { x: TERM.x + 18, y: TERM.y + 49, cmd: scribble(TERM.x + 36, TERM.y + 49, [2, 5], 10701, 8.4) },
		big,
		small: verdicts(V.oldSize, V.oldMark, 10311),
		wash: washOver(V.x - 8, V.y - V.size - 2, V.x + big.tickX + V.mark * 1.2 + 8, V.y + 8, 10801),
		pencil: ed.pencil + pencil([[CODE.x + CODE.indent - 8, r(0) + 10], [CODE.x + CODE.indent - 8, r(4) - 6]], 10901) + pencil([[TERM.x - 10, V.y + 6], [TERM.x + TERM.w + 20, V.y + 7]], 10902),
	};
}
