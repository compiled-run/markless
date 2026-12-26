// A dungeon corridor seen from above, the door at its end, and the room behind it that is on the page only while you are inside.
import { at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke, wash } from '../pen.ts';
import type { P } from '../pen.ts';

export const W = 600;
export const H = 260;
const CORRIDOR = { x0: 16, x1: 300, y0: 100, y1: 170 };
const ROOM = { x0: 306, x1: 588, y0: 18, y1: 252, wall: 14 };
/** Where the hero stands in the corridor and in the room. */
export const OUTSIDE: P = [200, 135];
export const INSIDE: P = [372, 135];
export const DOOR = { x: 300, y0: 106, y1: 164 };
/** Each pot's centre; the pots are real checkboxes laid over the drawing. */
export const POTS: P[] = [[530, 76], [526, 196]];
const POT_R = 21;

function corridorArt() {
	const { x0, x1, y0, y1 } = CORRIDOR;
	const top: P[] = [[x0, y0], [x1, y0]];
	const bottom: P[] = [[x0, y1], [x1, y1]];
	const end: P[] = [[x1, y0 - 16], [x1, DOOR.y0], [x1, DOOR.y1], [x1, y1 + 16]];
	const stones = [[x0 + 30, y0 - 16, x1, y0], [x0 + 30, y1, x1, y1 + 16]].map(([a, b, c, d], i) => hatch(box(a!, b!, c!, d!), i ? 2.2 : -0.9, 3, 2101 + i, { cluster: 4, skip: 0.3, trim: 0.4 })).join('');
	const joints = [70, 150, 230].flatMap((x, i) => [stroke([[x, y0 - 15], [x + 1, y0 - 1]], { w: 0.8, seed: 2110 + i, over: 0.3 }), stroke([[x + 30, y1 + 1], [x + 31, y1 + 15]], { w: 0.8, seed: 2120 + i, over: 0.3 })]).join('');
	return {
		floor: shape(box(x0, y0, x1, y1)),
		ink: line(top, { w: 1.6, heavy: 0.8, seed: 2102, over: 0.8 }) + line(bottom, { w: 1.6, heavy: 1, seed: 2103, over: 0.8 }) + stroke(end.slice(0, 2), { w: 1.6, seed: 2104, over: 0.4 }) + stroke(end.slice(2), { w: 1.6, seed: 2105, over: 0.4 }) + joints,
		stones,
		flags: [90, 180, 260].map((x, i) => stroke([[x, y0 + 4], [x - 2, y1 - 4]], { w: 0.5, seed: 2130 + i, over: 0.2 })).join(''),
	};
}

function doorArt() {
	const leaf = box(DOOR.x - 5, DOOR.y0 + 1, DOOR.x + 5, DOOR.y1 - 1, 2);
	return {
		paper: shape(leaf),
		wash: wash(leaf, 2201, 1.4, 1),
		ink: outline(leaf, { w: 1.3, heavy: 1, seed: 2202 }) + stroke([[DOOR.x - 1, DOOR.y0 + 6], [DOOR.x - 1, DOOR.y1 - 6]], { w: 0.6, seed: 2203, over: 0.2 }),
		swing: shape(curve([[DOOR.x - 6, DOOR.y0], [DOOR.x - 32, DOOR.y0 + 8], [DOOR.x - 54, DOOR.y0 + 30]], 6), false),
		hit: shape(box(DOOR.x - 30, CORRIDOR.y0 - 6, DOOR.x + 24, CORRIDOR.y1 + 6)),
	};
}

function roomArt() {
	const { x0, x1, y0, y1, wall } = ROOM;
	const outer = box(x0, y0, x1, y1, 3);
	const inner = box(x0 + wall, y0 + wall, x1 - wall, y1 - wall, 2);
	const bands = [box(x0, y0, x1, y0 + wall), box(x0, y1 - wall, x1, y1), box(x1 - wall, y0, x1, y1), box(x0, y0, x0 + wall, DOOR.y0), box(x0, DOOR.y1, x0 + wall, y1)];
	const floorLines = [
		...[96, 168].map((y, i) => line(curve([[x0 + wall + 2, y], [x1 - wall - 2, y + (i ? -1 : 1)]], 2), { w: 0.5, seed: 2310 + i, over: 0.2 })),
		...[392, 470].map((x, i) => line([[x, y0 + wall + 2], [x + (i ? 1 : -1), y1 - wall - 2]], { w: 0.5, seed: 2320 + i, over: 0.2 })),
	].join('');
	return {
		floor: shape(inner),
		wash: wash(box(x0 + wall + 8, y0 + wall + 8, x1 - wall - 8, y1 - wall - 8), 2301, 3, 5),
		walls: bands.map((b, i) => hatch(b, i % 2 ? 2.3 : -0.8, 2.6, 2340 + i, { cluster: 4, skip: 0.25, trim: 0.35 })).join(''),
		ink: outline(outer, { w: 1.8, heavy: 1.2, seed: 2302 }) + line([[x0 + wall, DOOR.y1], [x0 + wall, y1 - wall], [x1 - wall, y1 - wall], [x1 - wall, y0 + wall], [x0 + wall, y0 + wall], [x0 + wall, DOOR.y0]], { w: 1.2, heavy: 0.6, seed: 2303 }) + floorLines,
		paper: shape(outer),
	};
}

/** One pot, drawn about its own centre for the checkbox that sits on it: whole, and in shards. */
function potArt() {
	const r = POT_R;
	const body = ellipse(0, 0, r, r, 30);
	const whole = {
		paper: shape(body),
		hatch: hatch([[2, -r], [r, -6], [r, 8], [6, r], [10, 4]], 0.9, 2.3, 2401, { cluster: 3, skip: 0.1 }),
		ink: outline(body, { w: 1.5, heavy: 1.2, seed: 2402 }) + outline(ellipse(0, 0, 9, 9, 18), { w: 1.2, seed: 2403 }) + shape(ellipse(1, 1, 5, 5, 12)),
	};
	const shards: P[][] = [
		[[-20, -8], [-8, -14], [-4, -2], [-16, 2]],
		[[6, -18], [18, -10], [12, 0], [2, -6]],
		[[-12, 10], [-2, 6], [2, 16], [-10, 20]],
		[[10, 8], [22, 12], [16, 22], [6, 18]],
	];
	const broken = {
		paper: shards.map((s) => shape(s)).join(''),
		ink: shards.map((s, i) => outline(s, { w: 1.1, heavy: 0.8, seed: 2410 + i })).join('') + [[-2, 26], [26, 0], [-26, 24]].map(([x, y], i) => stroke([[x!, y!], [x! + 3, y! - 1]], { w: 1, seed: 2420 + i, over: 0.2 })).join(''),
	};
	return { r: at(r * 1.4), whole, broken };
}

function heroArt() {
	const cloak = curve([[0, -18], [14, -8], [16, 10], [0, 18], [-16, 10], [-14, -8], [0, -18]], 4);
	return {
		paper: shape(cloak),
		hatch: hatch([[2, -16], [16, 0], [12, 14], [0, 18], [6, 0]], 1, 2.2, 2501, { cluster: 3 }),
		ink: outline(cloak, { w: 1.3, heavy: 1, seed: 2502 }) + outline(ellipse(0, -2, 8, 8, 16), { w: 1.1, seed: 2503 }) + stroke([[10, -4], [24, -4]], { w: 1.4, seed: 2504, over: 0.3 }),
	};
}

/** The rest-state hint in pencil: an arrow along the corridor to the door. */
function hintArt() {
	const run: P[] = [[226, 120], [262, 118], [282, 122]];
	const tip = run.at(-1)!;
	return line(curve(run, 4), { w: 1, seed: 2601, over: 0.3 }) + stroke([[tip[0] - 8, tip[1] - 6], tip, [tip[0] - 8, tip[1] + 6]], { w: 1, seed: 2602, over: 0.3 });
}

/** The whole figure, frozen into room.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		outside: pt(OUTSIDE),
		inside: pt(INSIDE),
		pots: POTS.map(([x, y], i) => ({ key: 'pot' + i, x: x / W, y: y / H, size: (POT_R * 2.8) / W })),
		corridor: corridorArt(),
		door: doorArt(),
		room: roomArt(),
		pot: potArt(),
		hero: heroArt(),
		hint: hintArt(),
	};
}
