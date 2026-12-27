// A summoning circle, the crystal that powers it, and the familiar with its name sign that exist only while the crystal sits in the socket.
import { arc, at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke, wash } from '../pen.ts';
import type { P } from '../pen.ts';

export const W = 600;
export const H = 300;
const GROUND = 196;
/** The drawing starts this far down; nothing is drawn above it. */
export const TOP = 116;
export const CIRCLE: P = [270, 238];
/** Where the crystal stands when it powers the circle, and where it rests on the grass when it does not. */
export const SOCKET: P = [368, 262];
export const OFF: P = [70, 266];
/** The plank face the real name field sits on, in design units. */
export const PLANK = { x0: 428, y0: 158, x1: 590, y1: 202 };

function groundArt() {
	const strip: P[] = [[24, 276], [W - 24, 276], [W - 46, 294], [46, 294]];
	const tufts = [40, 150, 400, 560].map((x, i) => stroke([[x, GROUND], [x + 3, GROUND - 9], [x + 7, GROUND]], { w: 0.9, seed: 1130 + i, over: 0.3 })).join('');
	return {
		ink: line(curve([[16, GROUND], [W / 2, GROUND + 1], [W - 16, GROUND - 1]], 6), { w: 1.5, heavy: 0.6, seed: 1101, over: 1 }) + tufts,
		hatch: hatch(strip, 2.5, 7, 1102, { cluster: 4, skip: 0.45, trim: 0.55 }),
	};
}

function circleArt() {
	const [cx, cy] = CIRCLE;
	const runes = Array.from({ length: 7 }, (_, i) => {
		const a = Math.PI * 1.12 + (i / 6) * Math.PI * 0.76;
		const p: P = [cx + Math.cos(a) * 141, cy + Math.sin(a) * 27];
		return stroke([[p[0] - 4, p[1] - 2], [p[0], p[1] + 3], [p[0] + 4, p[1] - 2]], { w: 0.8, seed: 1210 + i, over: 0.2 });
	}).join('');
	const front = Array.from({ length: 6 }, (_, i) => {
		const a = Math.PI * 0.2 + (i / 5) * Math.PI * 0.6;
		const p: P = [cx + Math.cos(a) * 141, cy + Math.sin(a) * 27];
		return stroke([[p[0] - 4, p[1] + 2], [p[0], p[1] - 3], [p[0] + 4, p[1] + 2]], { w: 0.8, seed: 1220 + i, over: 0.2 });
	}).join('');
	const plinth = box(SOCKET[0] - 22, SOCKET[1] + 2, SOCKET[0] + 22, SOCKET[1] + 14, 2);
	return {
		ink: outline(ellipse(cx, cy, 152, 31, 60), { w: 1.5, heavy: 0.8, seed: 1201 }) + outline(ellipse(cx, cy, 130, 23, 52), { w: 0.9, seed: 1202 }) + runes + front,
		plinth: shape(plinth),
		plinthInk: outline(plinth, { w: 1.1, heavy: 0.8, seed: 1203 }) + outline(ellipse(SOCKET[0], SOCKET[1] + 3, 12, 3, 16), { w: 0.8, seed: 1204 }),
		plinthHatch: hatch([[SOCKET[0] + 2, SOCKET[1] + 6], [SOCKET[0] + 21, SOCKET[1] + 6], [SOCKET[0] + 21, SOCKET[1] + 14], [SOCKET[0] + 2, SOCKET[1] + 14]], 0.9, 2.2, 1205, { cluster: 3 }),
		pencil: shape(ellipse(cx, cy, 141, 27, 48)),
	};
}

/** The crystal, drawn about its own foot so the figure can move it. */
function crystalArt() {
	const body: P[] = [[0, -46], [13, -24], [10, 0], [0, 8], [-10, 0], [-13, -24]];
	const facets = [stroke([[0, -46], [-2, -22], [0, 8]], { w: 0.8, seed: 1302, over: 0.2 }), stroke([[-13, -24], [-2, -22], [13, -24]], { w: 0.8, seed: 1303, over: 0.2 })].join('');
	const lit: P[] = [[0, -46], [13, -24], [10, 0], [0, 8], [-2, -22]];
	const grow = 1.6;
	return {
		paper: shape(body),
		wash: wash(body, 1304, grow, 1.4),
		hatch: hatch(lit, 1.2, 2.4, 1305, { cluster: 3, skip: 0.1 }),
		ink: outline(body, { w: 1.3, heavy: 1, seed: 1301 }) + facets,
		shadow: hatch(ellipse(4, 9, 16, 4, 16), 0.2, 2, 1306, { cluster: 3 }),
		hit: shape(box(-30, -60, 30, 22)),
	};
}

function familiarArt() {
	const [cx] = CIRCLE;
	const base = CIRCLE[1] + 2;
	const knots: P[] = [[cx - 62, base], [cx - 66, base - 34], [cx - 50, base - 74], [cx - 14, base - 96], [cx + 22, base - 92], [cx + 54, base - 64], [cx + 66, base - 26], [cx + 62, base]];
	const blob = [...curve(knots, 6), [cx + 30, base + 4] as P, [cx - 30, base + 4] as P];
	const shade: P[] = [[cx + 18, base - 92], [cx + 70, base - 50], [cx + 66, base + 2], [cx + 20, base + 4], [cx + 40, base - 40]];
	const eyes = [cx - 20, cx + 20].map((x, i) => outline(ellipse(x, base - 52, 10, 13, 22), { w: 1.1, seed: 1410 + i }) + shape(ellipse(x + 2, base - 49, 4.5, 6.5, 14))).join('');
	return {
		paper: shape(blob),
		wash: wash(blob, 1402, 2, 3),
		hatch: hatch(shade, 1.05, 2.6, 1403, { cluster: 4, skip: 0.2, trim: 0.3 }),
		ink: outline(blob, { w: 1.8, heavy: 1.4, seed: 1401 }) + eyes + stroke(curve([[cx - 12, base - 28], [cx, base - 22], [cx + 12, base - 28]], 4), { w: 1.1, seed: 1420, over: 0.3 }),
		glint: stroke(curve([[cx - 44, base - 52], [cx - 38, base - 70], [cx - 24, base - 82]], 4), { w: 1, seed: 1421, over: 0.2 }),
		shadow: hatch(ellipse(cx + 8, base + 8, 72, 7, 24), 0.1, 2.2, 1404, { cluster: 4, skip: 0.15 }),
	};
}

function signArt() {
	const { x0, y0, x1, y1 } = PLANK;
	const stakeX = (x0 + x1) / 2;
	const plank = box(x0, y0, x1, y1, 3);
	const stake: P[] = [[stakeX - 6, y1], [stakeX + 6, y1], [stakeX + 5, 246], [stakeX, 252], [stakeX - 5, 246]];
	return {
		wood: shape(plank) + shape(stake),
		hatch: hatch(stake, 1.4, 2, 1503, { cluster: 3 }) + hatch([[x0 + 2, y1 - 6], [x1 - 2, y1 - 6], [x1 - 2, y1], [x0 + 2, y1]], 0.1, 2, 1504, { cluster: 4, skip: 0.2 }),
		ink: outline(plank, { w: 1.5, heavy: 1.2, seed: 1501 }) + outline(stake, { w: 1.1, heavy: 0.8, seed: 1502 }) + [x0 + 9, x1 - 9].map((x, i) => outline(ellipse(x, (y0 + y1) / 2, 2.2, 2.2, 8), { w: 0.7, seed: 1505 + i })).join(''),
	};
}

function puffArt() {
	const [cx] = CIRCLE;
	const cy = 196;
	const cloud = Array.from({ length: 56 }, (_, i): P => {
		const a = (i / 56) * Math.PI * 2;
		const r = 1 + 0.13 * Math.abs(Math.sin(a * 4));
		return [cx + Math.cos(a) * 58 * r, cy + Math.sin(a) * 38 * r];
	});
	const sparks = [0, 1, 2, 3, 4].map((i) => {
		const a = -Math.PI * 0.95 + i * 0.47;
		const p: P = [cx + Math.cos(a) * 78, cy + Math.sin(a) * 54];
		const q: P = [cx + Math.cos(a) * 92, cy + Math.sin(a) * 64];
		return stroke([p, q], { w: 1, seed: 1610 + i, over: 0.3 });
	}).join('');
	return { ink: outline(cloud, { w: 1.2, seed: 1601 }) + line(arc(cx - 6, cy + 2, 20, 12, 0.3, 5.4, 14), { w: 0.8, seed: 1602 }) + sparks };
}

/** The rest-state hint in pencil: a loose arrow from the crystal out to the grass. */
function hintArt() {
	const run = curve([[SOCKET[0] + 22, SOCKET[1] - 30], [SOCKET[0] + 30, SOCKET[1] - 50], [SOCKET[0] + 22, SOCKET[1] - 70]], 6);
	const tip = run.at(-1)!;
	return line(run, { w: 1, seed: 1701, over: 0.4 }) + stroke([[tip[0] - 9, tip[1] + 2], tip, [tip[0] + 3, tip[1] + 9]], { w: 1, seed: 1702, over: 0.3 });
}

/** The whole figure, frozen into summon.art.ts. */
export function drawing() {
	return {
		width: at(W),
		top: at(TOP),
		height: at(H - TOP),
		socket: pt(SOCKET),
		off: pt(OFF),
		plank: { x: PLANK.x0 / W, y: (PLANK.y0 - TOP) / (H - TOP), w: (PLANK.x1 - PLANK.x0) / W, h: (PLANK.y1 - PLANK.y0) / (H - TOP) },
		hint: hintArt(),
		ground: groundArt(),
		circle: circleArt(),
		crystal: crystalArt(),
		familiar: familiarArt(),
		sign: signArt(),
		puff: puffArt(),
	};
}
