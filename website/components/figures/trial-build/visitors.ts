// "Why it is caught": a small editor with the one real line and its build verdict, and two visitors' phones each showing a cart count.
import { ellipse, jitter } from '../ink/desk.ts';
import { hatch, line, outline, type P, pathOf } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';
import { button } from '../ink/screen.ts';
import { cross, MONO, rect, scribble, shadowUnder, strike, tick, washOver, windowSheet } from './sheet.ts';

export const VIEW = { w: 560, h: 290 } as const;
const CODE = { size: 15, line: 15, pitch: 26, x: 34, indent: 22, first: 68 } as const;
const UNIT = CODE.size * MONO;
const r = (i: number) => CODE.first + i * CODE.pitch;
const ED = { x: 8, y: 12, w: 258, h: 254 } as const;
const PHONE = { w: 112, h: 236, y: 22, xs: [296, 438] as const } as const;
const LINE_W = 'let cart = state(0)'.length * CODE.line * MONO;
const FOOT = { rule: r(4) + 16, y: r(4) + 56, size: 17, mark: 13 } as const;
const COUNT = { y: 164, size: 46, oldDx: -30, oldY: 122, oldSize: 17 } as const;

function phone(x: number, seed: number) {
	const { w, h, y } = PHONE;
	const body = rect(x, y, x + w, y + h, 17, seed, 0.9, 5);
	const screen = rect(x + 8, y + 26, x + w - 8, y + h - 24, 5, seed + 1, 0.6, 5);
	const speaker = rect(x + w / 2 - 14, y + 11, x + w / 2 + 14, y + 16, 2.5, seed + 2, 0.3, 3);
	const cx = x + w / 2;
	const basket: P[] = [[cx - 17, 52 + y], [cx + 15, 52 + y], [cx + 11, 68 + y], [cx - 13, 68 + y]];
	const tab = button(64, 34, seed + 10);
	return {
		cx,
		...shadowUnder(x, y, x + w, y + h, 17, seed + 3, 7),
		body: pathOf(body, true),
		screen: pathOf(screen, true),
		ink:
			outline(body, { w: 2.2, heavy: 1.8, centre: [cx, y + h / 2], seed: seed + 4 }) +
			outline(screen, { w: 1, seed: seed + 5 }) +
			outline(speaker, { w: 0.8, seed: seed + 6 }) +
			line([[cx - 18, y + h - 11], [cx + 18, y + h - 10.6]], { w: 1.6, seed: seed + 7 }),
		rim: hatch(rect(x + w - 8, y + 18, x + w - 2, y + h - 18, 2, seed + 8, 0.3, 4), 1.2, 2, seed + 9, { cluster: 5 }),
		cart:
			outline(jitter(basket, seed + 11, 0.6), { w: 1.1, seed: seed + 12 }) +
			line([[cx - 26, 46 + y], [cx - 20, 46 + y], [cx - 13, 68 + y]], { w: 1.1, seed: seed + 13 }) +
			line([[cx - 14, 74 + y], [cx + 12, 74 + y]], { w: 0.9, seed: seed + 14 }) +
			outline(jitter(ellipse(cx - 9, 79 + y, 3, 3, 12), seed + 15, 0.2), { w: 1, seed: seed + 16 }) +
			outline(jitter(ellipse(cx + 8, 79 + y, 3, 3, 12), seed + 17, 0.2), { w: 1, seed: seed + 18 }) +
			hatch(jitter(basket, seed + 11, 0.6), 1.1, 3, seed + 19, { cluster: 4, skip: 0.2 }),
		tab: { ...tab, x: cx - tab.width / 2, y: y + h - 70 },
		wash: washOver(cx - 34, COUNT.y - 38, cx + 34, COUNT.y + 8, seed + 20),
		strike: strike(-14, 14, -5, seed + 24),
	};
}

export function drawing() {
	const ed = windowSheet(ED.x, ED.y, ED.w, ED.h, 'editor', 9101);
	const header = [8, 6] as const;
	const end = CODE.x + header.reduce((s, n) => s + n + 1, 0) * UNIT;
	const foot: P[] = [[ED.x + 3, FOOT.rule], [ED.x + ED.w - 3, FOOT.rule + 0.5]];
	const a = phone(PHONE.xs[0], 9201);
	const b = phone(PHONE.xs[1], 9301);
	const big = { cross: cross(FOOT.mark, 9401), tick: tick(FOOT.mark * 1.1, 9402), textX: FOOT.mark + 8, tickX: 'built'.length * FOOT.size * MONO + 6 };
	return {
		view: VIEW,
		seats: {
			places: { top: { x: CODE.x, y: r(0) }, body: { x: CODE.x + CODE.indent, y: r(2) } },
			drag: { min: r(0) - 8, max: r(3) },
			foot: { x: CODE.x - 6, y: FOOT.y },
			count: COUNT,
			phones: [a.cx, b.cx] as [number, number],
		},
		editor: ed,
		code: {
			scribbles: scribble(CODE.x, r(1), header, 9501, UNIT) + scribble(CODE.x + CODE.indent, r(3), [8, 9], 9502, UNIT),
			braces: [
				{ x: end, y: r(1), t: '@{' },
				{ x: CODE.x, y: r(4), t: '}' },
			],
			guide: line([[CODE.x + 4, r(1) + 9], [CODE.x + 4.4, r(4) - 18]], { w: 0.5, seed: 9503, over: 0 }),
			zone: pathOf(rect(CODE.x - 8, r(1) + 9, ED.x + ED.w - 14, r(4) - 20, 6, 9504, 0.6, 6), true),
			foot: line(foot, { w: 1, seed: 9505 }) + hatch([[ED.x + 3, FOOT.rule], [ED.x + ED.w - 3, FOOT.rule], [ED.x + ED.w - 3, FOOT.rule + 12], [ED.x + 3, FOOT.rule + 12]], 0.1, 2.4, 9506, { cluster: 6, skip: 0.3 }),
		},
		line: {
			wash: washOver(-5, -CODE.line - 1, LINE_W + 5, 6, 9601),
			lift: { shade: pathOf(rect(2, 3, LINE_W + 10, 12, 5, 9602, 0.8, 5), true), hatch: hatch(rect(2, 3, LINE_W + 10, 12, 5, 9603, 0.8, 5), -0.45, 2.6, 9604, { cluster: 4, skip: 0.35 }) },
			grab: pathOf(rect(-8, -CODE.line - 4, LINE_W + 8, 9, 6, 9605, 0.6, 4), true),
			hint: line([[LINE_W + 16, 14], [LINE_W + 19, 0], [LINE_W + 17, -14]], { w: 1.4, seed: 9606 }) + line([[LINE_W + 11, -6], [LINE_W + 17, -15], [LINE_W + 24, -7]], { w: 1.4, seed: 9607 }),
		},
		big,
		wash: washOver(CODE.x - 12, FOOT.y - FOOT.size - 2, CODE.x - 6 + big.tickX + FOOT.mark * 1.2 + 6, FOOT.y + 7, 9701),
		phones: [a, b] as [typeof a, typeof b],
		tie: pencil(jitter(ellipse((a.cx + b.cx) / 2, COUNT.y - 16, (b.cx - a.cx) / 2 + 40, 34, 40), 9801, 2), 9802, true, 2),
		pencil: ed.pencil + pencil([[PHONE.xs[0] - 12, PHONE.y - 4], [PHONE.xs[1] + PHONE.w + 16, PHONE.y - 3]], 9901) + pencil([[CODE.x + CODE.indent - 6, r(1) + 10], [CODE.x + CODE.indent - 6, r(4) - 4]], 9902),
	};
}
