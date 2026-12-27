// Two houses face to face across a street: your window with two paper planes on the sill, the sash window opposite, and the flight paths the planes take between them.
import { arc, at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';

export const W = 1000;
export const H = 640;
const GROUND = 600;

/** Your window: the opening, and the sill the planes rest on. */
const MINE = { x0: 40, x1: 220, y0: 230, y1: 450 };
/** The window across the street: the opening, where the sashes meet, and how far the lower sash rises. */
const THEIRS = { x0: 805, x1: 955, y0: 195, y1: 465, meet: 330 };
export const RISE = 122;

const LOOP_FROM: P = [100, 418];
const STRAIGHT_FROM: P = [166, 430];
const PIN: P = [880, 418];
const HIT: P = [738, 402];

/** One paper plane, side on, nose to the right, about its own centre. */
function planeArt() {
	const k = 1.25;
	const wing: P[] = [[62 * k, 4], [-58 * k, -44 * k], [-48 * k, 6]];
	const keel: P[] = [[62 * k, 4], [-48 * k, 6], [-54 * k, 26 * k]];
	const crease: P[] = [[60 * k, 4], [-50 * k, 6]];
	return {
		wing: shape(wing),
		keel: shape(keel),
		tone: hatch(keel, 0.5, 3.2, 5101, { cluster: 3, skip: 0.15, trim: 0.3 }),
		ink: outline(wing, { w: 1.6, heavy: 0.9, seed: 5102 }) + outline(keel, { w: 1.5, heavy: 1.2, seed: 5103 }) + stroke(crease, { w: 1.2, seed: 5104, over: 0.6 }),
		wash: wash(wing, 5105, 2, 2),
		number: pt([-18, -12]),
	};
}

/** A few patches of bricks on a wall, as an illustrator leaves them. */
function brick(spots: P[], seed: number) {
	return spots
		.flatMap(([x, y], k) =>
			[[0, 0], [56, 0], [28, 26], [-28, 26], [84, 26]].slice(0, 3 + (k % 3)).map(([dx, dy], i) => line([...box(x + dx, y + dy, x + dx + 52, y + dy + 22, 2), [x + dx + 2, y + dy]], { w: 0.8, seed: seed + k * 10 + i, over: 0.4 })),
		)
		.join('');
}

function houseArt(x0: number, x1: number, top: number, bricks: P[], seed: number) {
	const wall: P[] = [[x0, top], [x1, top], [x1, GROUND], [x0, GROUND]];
	const edge = x0 === 0 ? x1 : x0;
	const chimneyX = x0 === 0 ? 60 : x1 - 110;
	const chimney: P[] = box(chimneyX, top - 70, chimneyX + 46, top);
	const pot: P[] = box(chimneyX + 8, top - 86, chimneyX + 26, top - 70, 2);
	return {
		wall: shape(wall) + shape(chimney) + shape(pot),
		texture: brick(bricks, seed + 10) + hatch(box(x0, top + 26, x1, GROUND), -0.75, 9, seed, { cluster: 3, skip: 0.8, trim: 0.7 }) + hatch(chimney, 1.2, 3.2, seed + 4, { cluster: 3, skip: 0.2 }),
		ink:
			line([[edge, top - 4], [edge + 1, GROUND + 2]], { w: 2.2, heavy: 1.2, seed: seed + 1, over: 1 }) +
			line([[x0 - 6, top], [x1 + 6, top + 1]], { w: 2.2, heavy: 1, seed: seed + 2, over: 1 }) +
			line([[x0 - 2, top + 22], [x1 + 2, top + 23]], { w: 1.1, seed: seed + 3, over: 1 }) +
			outline(chimney, { w: 1.5, heavy: 1, seed: seed + 5 }) +
			outline(pot, { w: 1.2, seed: seed + 6 }),
	};
}

/** A soft cloud of a few bumps. */
function cloud(cx: number, cy: number, size: number, seed: number) {
	const bumps: P[] = curve([[cx - size, cy + 10], [cx - size * 0.9, cy - 6], [cx - size * 0.45, cy - 16], [cx - size * 0.1, cy - 30], [cx + size * 0.35, cy - 20], [cx + size * 0.7, cy - 22], [cx + size, cy - 2], [cx + size * 0.9, cy + 10]], 6);
	return { fill: shape([...bumps, [cx - size, cy + 10]]), ink: line(bumps, { w: 1.2, heavy: 0.6, seed, over: 0.6 }) + stroke([[cx - size * 0.8, cy + 11], [cx + size * 0.8, cy + 10]], { w: 0.7, seed: seed + 1, over: 0.4 }) };
}

/** A street lamp on the pavement between the houses. */
function lampArt() {
	const x = 500;
	const post: P[] = box(x - 5, 470, x + 5, GROUND);
	const head: P[] = [[x - 24, 452], [x + 24, 452], [x + 14, 476], [x - 14, 476]];
	const cap: P[] = curve([[x - 28, 452], [x, 432], [x + 28, 452]], 4);
	return {
		fill: shape(post) + shape(head),
		ink: outline(post, { w: 1.3, heavy: 1, seed: 5801 }) + outline(head, { w: 1.3, heavy: 0.9, seed: 5802 }) + line(cap, { w: 1.6, heavy: 1, seed: 5803 }) + outline(box(x - 12, GROUND - 14, x + 12, GROUND), { w: 1.2, seed: 5804 }),
		tone: hatch(post, 1.57, 2.4, 5805, { cluster: 3 }),
	};
}

function mineArt() {
	const { x0, x1, y0, y1 } = MINE;
	const opening = box(x0, y0, x1, y1);
	const frame = box(x0 - 12, y0 - 12, x1 + 12, y1);
	const sill = box(x0 - 24, y1, x1 + 28, y1 + 22, 3);
	const curtain: P[] = curve([[x0, y0], [x0 + 40, y0 + 6], [x0 + 26, y0 + 90], [x0 + 34, y0 + 150], [x0, y0 + 170]], 6);
	return {
		dark: shape(opening),
		gloom: hatch(opening, 0.9, 3.4, 5201, { cluster: 5, skip: 0.2, trim: 0.3 }) + hatch(opening, -0.6, 4.2, 5202, { cluster: 4, skip: 0.35, trim: 0.4 }),
		curtain: shape(curtain),
		sill: shape(sill),
		ink:
			outline(frame, { w: 1.8, heavy: 1.1, seed: 5203 }) +
			outline(opening, { w: 1.4, heavy: 0.9, seed: 5204 }) +
			outline(sill, { w: 1.8, heavy: 1.4, seed: 5205 }) +
			line(curtain, { w: 1.2, heavy: 0.8, seed: 5206 }) +
			stroke([[x0 + 12, y0 + 30], [x0 + 18, y0 + 140]], { w: 0.8, seed: 5207, over: 0.4 }),
		shade: hatch(box(x0 - 20, y1 + 22, x1 + 24, y1 + 40), 0.15, 2.4, 5208, { cluster: 4, skip: 0.2 }),
		curtainTone: hatch(curtain, 1.4, 3, 5209, { cluster: 3, skip: 0.2 }),
	};
}

/** The sash window opposite: the room behind, the fixed upper sash, and the lower sash that rises. */
function theirsArt() {
	const { x0, x1, y0, y1, meet } = THEIRS;
	const opening = box(x0, y0, x1, y1);
	const frame = box(x0 - 14, y0 - 14, x1 + 14, y1 + 2);
	const sill = box(x0 - 26, y1 + 2, x1 + 26, y1 + 22, 3);
	const sash = (top: number, bottom: number): P[] => box(x0 + 2, top, x1 - 2, bottom);
	const pane = (top: number, bottom: number, left: boolean): P[] => box(left ? x0 + 14 : (x0 + x1) / 2 + 4, top + 12, left ? (x0 + x1) / 2 - 4 : x1 - 14, bottom - 12);
	const glints = (top: number, seed: number) =>
		[0, 1].map((k) => stroke([[x0 + 24 + k * 78, top + 56], [x0 + 46 + k * 78, top + 28]], { w: 1, seed: seed + k, over: 0.3 })).join('') +
		stroke([[x0 + 32, top + 64], [x0 + 46, top + 46]], { w: 0.7, seed: seed + 5, over: 0.2 });
	const upper = sash(y0 - 2, meet + 6);
	const lower = sash(meet - 4, y1);
	const board = box(x0 + 22, meet + 24, x1 - 22, y1 - 10, 4);
	return {
		room: shape(opening),
		gloom: hatch(opening, 0.85, 3.6, 5301, { cluster: 5, skip: 0.2, trim: 0.3 }) + hatch(opening, -0.7, 4.6, 5302, { cluster: 4, skip: 0.4, trim: 0.4 }),
		board: shape(board),
		boardInk: outline(board, { w: 1.2, heavy: 0.8, seed: 5303 }),
		boardTone: hatch(board, 0.3, 4, 5304, { cluster: 3, skip: 0.5, trim: 0.5 }),
		frame: outline(frame, { w: 1.8, heavy: 1.1, seed: 5305 }) + outline(sill, { w: 1.8, heavy: 1.4, seed: 5306 }),
		sill: shape(sill),
		shade: hatch(box(x0 - 22, y1 + 22, x1 + 22, y1 + 40), 0.15, 2.4, 5307, { cluster: 4, skip: 0.2 }),
		upper: { glass: shape(pane(y0 - 2, meet + 6, true)) + shape(pane(y0 - 2, meet + 6, false)), wood: shape(upper), ink: outline(upper, { w: 1.5, heavy: 1, seed: 5308 }) + outline(pane(y0 - 2, meet + 6, true), { w: 1, seed: 5309 }) + outline(pane(y0 - 2, meet + 6, false), { w: 1, seed: 5310 }) + glints(y0, 5311) },
		lower: { glass: shape(pane(meet - 4, y1, true)) + shape(pane(meet - 4, y1, false)), wood: shape(lower), ink: outline(lower, { w: 1.6, heavy: 1.2, seed: 5320 }) + outline(pane(meet - 4, y1, true), { w: 1, seed: 5321 }) + outline(pane(meet - 4, y1, false), { w: 1, seed: 5322 }) + glints(meet, 5323) + stroke([[(x0 + x1) / 2 - 10, y1 - 6], [(x0 + x1) / 2 + 10, y1 - 6]], { w: 2, seed: 5328, over: 0.2 }) },
		rise: at(RISE),
	};
}

/** The pin through the plane's middle, a round head and a shine. */
function pinArt() {
	const head = ellipse(34, -2, 9, 9, 16);
	return { head: shape(head), ink: outline(head, { w: 1.2, heavy: 0.8, seed: 5401 }) + stroke([[31, -6], [34, -7]], { w: 0.9, seed: 5402, over: 0.2 }) };
}

/** A few bursts of ink where the late plane hits the glass. */
function bonkArt() {
	const [x, y] = [HIT[0] + 78, HIT[1]];
	return [0, 1, 2, 3, 4, 5].map((k) => {
		const a = 1.75 + k * 0.55;
		return stroke([[x + Math.cos(a) * 14, y + Math.sin(a) * 14], [x + Math.cos(a) * 38, y + Math.sin(a) * 38]], { w: 2, seed: 5501 + k, over: 0.2 });
	}).join('');
}

function streetArt() {
	const road: P[] = [[0, GROUND], [W, GROUND], [W, H], [0, H]];
	return {
		road: hatch(road, 0.08, 4.6, 5601, { cluster: 5, skip: 0.35, trim: 0.5 }),
		ink: line([[0, GROUND], [W / 2, GROUND + 1], [W, GROUND]], { w: 2, heavy: 1.2, seed: 5602, over: 1 }) + [140, 380, 620, 860].map((x, i) => stroke([[x, GROUND + 22], [x + 70, GROUND + 22.5]], { w: 2.4, seed: 5603 + i, over: 0.3 })).join(''),
		pencil: shape([[0, GROUND - 0.5], [W, GROUND - 0.5]], false) + shape([[0, MINE.y1], [W, MINE.y1]], false) + shape([[0, THEIRS.meet], [W, THEIRS.meet]], false),
	};
}

const angleAt = (a: P, b: P) => Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI);

/** The two flights as plain paths for CSS offset-path, and how far along the long one the glass is. */
function flightArt() {
	const straight = curve([STRAIGHT_FROM, [330, 372], [540, 344], [730, 368], PIN], 10);
	const centre: P = [482, 250];
	const r = 96;
	const into = curve([LOOP_FROM, [230, 372], [390, 348], [centre[0], centre[1] + r]], 10);
	const loop = arc(centre[0], centre[1], r, r, Math.PI / 2, -1.5 * Math.PI, 48);
	const out = curve([[centre[0], centre[1] + r], [610, 360], [680, 384], HIT], 10);
	const flight = [...into, ...loop.slice(1), ...out.slice(1)];
	return {
		straight: shape(straight, false),
		loop: shape(flight, false),
		pencil: shape(straight, false) + shape(flight, false),
		pinAngle: angleAt(straight.at(-2) ?? PIN, PIN),
	};
}

/** A box in the scene as CSS percentages, for the button laid over it. */
const spot = (x0: number, y0: number, x1: number, y1: number) => `left:${(x0 / W) * 100}%;top:${(y0 / H) * 100}%;width:${((x1 - x0) / W) * 100}%;height:${((y1 - y0) / H) * 100}%`;

const place = ([x, y]: P, angle = 0) => `translate(${at(x)} ${at(y)}) rotate(${angle})`;

/** The whole figure, frozen into planes.art.ts. */
export function drawing() {
	const flights = flightArt();
	return {
		width: at(W),
		height: at(H),
		mine: { house: houseArt(0, 250, 90, [[24, 150], [150, 520], [-20, 480]], 5700), window: mineArt() },
		theirs: { house: houseArt(760, W, 70, [[860, 112], [790, 530], [930, 540]], 5710), window: theirsArt() },
		clouds: [cloud(330, 110, 70, 5901), cloud(660, 70, 52, 5911)],
		lamp: lampArt(),
		street: streetArt(),
		plane: planeArt(),
		pin: pinArt(),
		bonk: bonkArt(),
		flights,
		sill: { loop: place(LOOP_FROM), straight: place(STRAIGHT_FROM) },
		pinned: place(PIN, flights.pinAngle),
		hand: spot(MINE.x0 - 24, MINE.y1 - 86, MINE.x1 + 28, MINE.y1 + 24),
	};
}
