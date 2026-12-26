// Two identical cards on a picture ledge, each with its file tab and class label, a tin of yellow paint from left.tsui on the table below, and the brush resting in it.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import type { Card, Face, Scopes } from './model.ts';

export const W = 440;
export const H = 292;
const LEDGE = 172;
const TABLE = 264;
const CARD = { top: 48, bottom: LEDGE - 2, width: 160 };
const LEFT_X = 34;
const RIGHT_X = W - LEFT_X - CARD.width;
const POT = { cx: 220, rim: 206, rx: 66, ry: 9, bottom: TABLE - 2 };


function wallArt() {
	const wall = box(0, 0, W, TABLE);
	const ledge: P[] = [[8, LEDGE], [W - 8, LEDGE], [W - 8, LEDGE + 12], [8, LEDGE + 12]];
	const lip: P[] = [[8, LEDGE - 5], [W - 8, LEDGE - 5], [W - 8, LEDGE], [8, LEDGE]];
	const under: P[] = [[14, LEDGE + 12], [W - 14, LEDGE + 12], [W - 26, LEDGE + 24], [26, LEDGE + 24]];
	const table: P[] = [[0, TABLE], [W, TABLE], [W, H], [0, H]];
	const guides = [LEDGE - 140, LEDGE - 70].map((y) => shape([[0, y], [W, y + 0.4]], false)).join('') + shape([[W / 2, 0], [W / 2, TABLE]], false);
	return {
		wall: shape(wall),
		guides,
		ledge: shape(ledge) + shape(lip),
		grain: hatch(ledge, 0.03, 3.2, 5102, { cluster: 5, skip: 0.45, trim: 0.6, bow: 0.4 }),
		under: hatch(under, -0.8, 3, 5103, { cluster: 4, skip: 0.35, trim: 0.5 }),
		table: hatch(table, 2.6, 5, 5104, { cluster: 4, skip: 0.4, trim: 0.45 }),
		ink:
			outline(ledge, { w: 1.5, heavy: 1.2, seed: 5105, centre: [W / 2, LEDGE] }) +
			outline(lip, { w: 1.2, heavy: 0.8, seed: 5106 }) +
			stroke([[0, TABLE], [W, TABLE + 1]], { w: 1.8, heavy: 1, seed: 5107, over: 1 }),
	};
}

/** One card standing on the ledge: a folder tab on top, a face with a little portrait and three lines, and a paper label strip for its class. */
function cardArt(card: Card, x0: number, seed: number) {
	const x1 = x0 + CARD.width;
	const { top, bottom } = CARD;
	const face = box(x0, top, x1, bottom, 6);
	const tab: P[] = [[x0 + 6, top + 1], ...curve([[x0 + 8, top - 4], [x0 + 12, top - 17], [x0 + 18, top - 19]], 3), [x0 + 92, top - 19], ...curve([[x0 + 98, top - 17], [x0 + 102, top - 4], [x0 + 104, top + 1]], 3)];
	const label = box(x0 + 10, bottom - 34, x1 - 10, bottom - 10, 3);
	const head = ellipse(x0 + 34, top + 38, 15, 15, 26);
	const lines = [0, 1, 2].map((k) => {
		const y = top + 28 + k * 12;
		const end = x1 - 18 - k * 22;
		return stroke(curve([[x0 + 60, y], [(x0 + 60 + end) / 2, y + 0.8], [end, y - 0.4]], 4), { w: 1.3, seed: seed + 10 + k, over: 0.4 });
	}).join('');
	const shadow: P[] = [[x1, top + 8], [x1 + 9, top + 14], [x1 + 9, bottom], [x1, bottom]];
	const inner = box(x0 + 3, top + 3, x1 - 3, bottom - 3, 5);
	const beads = Array.from({ length: 7 }, (_, k) => {
		const x = x0 + 22 + k * 19 + (k % 2) * 4;
		const y = top + 18 + ((k * 37) % 70);
		const r = 3 + (k % 3);
		const drop: P[] = curve([[x, y - r * 1.9], [x + r, y - r * 0.2], [x + r * 0.7, y + r * 0.8], [x, y + r], [x - r * 0.7, y + r * 0.8], [x - r, y - r * 0.2], [x, y - r * 1.9]], 3);
		return { fill: shape(drop), ink: outline(drop, { w: 0.8, seed: seed + 40 + k }) };
	});
	const beadArt = { fill: beads.map((b) => b.fill).join(''), ink: beads.map((b) => b.ink).join('') };
	const puddle = box(x0 + 52, LEDGE - 9, x0 + 112, LEDGE - 4, 2);
	return {
		card,
		face: shape(face),
		tab: shape(tab),
		label: shape(label),
		shadow: hatch(shadow, 1.3, 2.2, seed + 1, { cluster: 3, skip: 0.2 }),
		ink:
			outline(face, { w: 1.6, heavy: 1.3, seed: seed + 2, centre: [(x0 + x1) / 2, (top + bottom) / 2] }) +
			line(tab, { w: 1.3, heavy: 0.8, seed: seed + 3 }) +
			outline(label, { w: 1, seed: seed + 4 }),
		doodle:
			outline(head, { w: 1.2, heavy: 0.7, seed: seed + 5 }) +
			stroke(curve([[x0 + 26, top + 64], [x0 + 34, top + 56], [x0 + 42, top + 64]], 4), { w: 1.1, seed: seed + 6, over: 0.3 }) +
			lines,
		tone: hatch([[x0 + 40, top + 26], [x0 + 49, top + 34], [x0 + 46, top + 50], [x0 + 38, top + 52]], 1.2, 1.8, seed + 7, { cluster: 3 }),
		wash: card === 'left' ? wash(inner, seed + 20, 2, 3) : '',
		pool: card === 'left' ? wash(ellipse(x1 - 40, bottom - 40, 30, 22, 24), seed + 21, 1, 3) : '',
		beads: card === 'right' ? beadArt : { fill: '', ink: '' },
		puddle: card === 'right' ? wash(puddle, seed + 30, 1.2, 1.5) : '',
		puddleInk: card === 'right' ? line(curve([[x0 + 50, LEDGE - 5], [x0 + 82, LEDGE - 7], [x0 + 114, LEDGE - 5]], 4), { w: 0.8, seed: seed + 31 }) : '',
		tabText: [at(x0 + 55), at(top - 6)],
		labelText: [at((x0 + x1) / 2), at(bottom - 18.5)],
		bounds: { x0: at(x0), y0: at(top), x1: at(x1), y1: at(bottom) } satisfies Face,
	};
}

/** The tin: a rim with the paint surface inside, a body with drips, ears, a paper label with its own file tab. */
function potArt() {
	const { cx, rim, rx, ry, bottom } = POT;
	const rimRing = ellipse(cx, rim, rx, ry, 48);
	const paint = ellipse(cx, rim + 1.5, rx - 6, ry - 3, 40);
	const body: P[] = [[cx - rx, rim], [cx - rx + 2, bottom - 4], ...curve([[cx - rx + 4, bottom - 2], [cx, bottom + 6], [cx + rx - 4, bottom - 2]], 8), [cx + rx - 2, bottom - 4], [cx + rx, rim]];
	const front = curve([[cx - rx, rim], [cx, rim + ry + 0.5], [cx + rx, rim]], 10);
	const label = box(cx - rx + 8, rim + 26, cx + rx - 8, bottom - 6, 2);
	const tab: P[] = [[cx - rx + 12, rim + 26], [cx - rx + 15, rim + 13], [cx - rx + 78, rim + 13], [cx - rx + 81, rim + 26]];
	const drip = (x: number, len: number): P[] => curve([[x - 4, rim + 4], [x - 3.5, rim + len], [x, rim + len + 4], [x + 3.5, rim + len], [x + 4, rim + 4]], 3);
	const drips = [drip(cx - 38, 14), drip(cx + 44, 9)];
	const side: P[] = [[cx + rx - 18, rim + 8], [cx + rx, rim + 2], [cx + rx - 2, bottom - 4], [cx + rx - 16, bottom]];
	return {
		body: shape(body),
		paint: shape(paint),
		paintWash: wash(paint, 5201, 0.3, 1),
		drips: drips.map((d) => shape(d)).join(''),
		label: shape(label) + shape(tab),
		tone: hatch(side, 1.45, 2, 5202, { cluster: 3, skip: 0.15 }) + hatch([[cx - rx + 2, rim + 6], [cx - rx + 10, rim + 8], [cx - rx + 10, bottom - 2], [cx - rx + 3, bottom - 4]], 1.5, 2.2, 5203, { cluster: 3, skip: 0.3 }),
		shadow: hatch(ellipse(cx + 10, bottom + 3, rx + 6, 5, 30), 0.12, 2.2, 5204, { cluster: 4, skip: 0.2 }),
		ink:
			outline(rimRing, { w: 1.5, heavy: 1, seed: 5205 }) +
			line(body, { w: 1.6, heavy: 1.3, seed: 5206 }) +
			line(front, { w: 1.2, seed: 5207 }) +
			outline(label, { w: 1, seed: 5208 }) +
			line(tab, { w: 1, seed: 5209 }) +
			drips.map((d, i) => line(d, { w: 0.9, seed: 5210 + i })).join('') +
			[-1, 1].map((s, i) => outline(box(cx + s * (rx + 2) - 4, rim + 6, cx + s * (rx + 2) + 4, rim + 14, 2), { w: 1, seed: 5214 + i })).join(''),
		tabText: [at(cx - rx + 46.5), at(rim + 23)],
		ruleText: [at(cx), at(bottom - 15)],
	};
}

/** The brush resting in the tin, tip down and leaning right: bristles dipped yellow, a hatched ferrule, a pink handle. */
function brushArt() {
	const lean = -0.1;
	const tip: P = [234, POT.rim + 1];
	const turn = ([x, y]: P): P => [tip[0] + x * Math.cos(lean) - y * Math.sin(lean), tip[1] + x * Math.sin(lean) + y * Math.cos(lean)];
	const bristles: P[] = curve([[-8, -26], [-8, -10], [-5, -1], [0, 1], [5, -1], [8, -10], [8, -26]], 3).map(turn);
	const dipped: P[] = curve([[-8, -12], [-6, -3], [0, 1], [6, -3], [8, -12]], 3).map(turn);
	const ferrule = ([[-8, -26], [8, -26], [7, -40], [-7, -40]] as P[]).map(turn);
	const handle: P[] = curve([[-6, -40], [-4.5, -80], [-4, -104], [0, -110], [4, -104], [4.5, -80], [6, -40]], 4).map(turn);
	const all = [...bristles, ...ferrule, ...handle];
	const pad = 8;
	const x0 = Math.min(...all.map((p) => p[0])) - pad;
	const y0 = Math.min(...all.map((p) => p[1])) - pad;
	const x1 = Math.max(...all.map((p) => p[0])) + pad;
	const y1 = Math.max(...all.map((p) => p[1])) + pad;
	const hairs = [-4, 0, 4].map((x, i) => stroke([turn([x, -24]), turn([x * 0.7, -6])], { w: 0.6, seed: 5320 + i, over: 0.2 })).join('');
	return {
		handle: shape(handle),
		bristles: shape(bristles),
		dipped: shape(dipped),
		ferrule: shape(ferrule),
		ink:
			outline(handle, { w: 1.2, heavy: 0.9, seed: 5301 }) +
			outline(bristles, { w: 1.1, heavy: 0.8, seed: 5302 }) +
			outline(ferrule, { w: 1.1, seed: 5303 }) +
			hairs,
		tone: hatch(ferrule, 0.2, 1.6, 5304, { cluster: 3 }),
		hit: shape(box(x0, y0, x1, y1)),
		tip: [at(tip[0]), at(tip[1])],
		aims: {
			left: [at(LEFT_X + 128 - tip[0]), at(CARD.top + 74 - tip[1])],
			right: [at(RIGHT_X + 128 - tip[0]), at(CARD.top + 74 - tip[1])],
		},
	};
}

/** The whole figure, frozen into paint-pot.art.ts; the added classes come from the compiler. */
export function drawing(scopes: Scopes) {
	const left = cardArt('left', LEFT_X, 5400);
	const right = cardArt('right', RIGHT_X, 5500);
	return {
		width: at(W),
		height: at(H),
		scopes,
		wall: wallArt(),
		cards: [left, right],
		faces: { left: left.bounds, right: right.bounds },
		pot: potArt(),
		brush: brushArt(),
	};
}
