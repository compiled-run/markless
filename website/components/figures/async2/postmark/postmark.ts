// A front hall seen from above: the street outside with a post box, a short road and a long road round the green, the door with its letterbox, and the doormat inside; plus the letters' routes.
import { lengthOf } from '../../ink/ink.ts';
import { arc, at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';
import type { Road } from './model.ts';

export const W = 900;
export const H = 760;
const WALL = 330;
const SLOT: P = [560, 341];
const MAT = { x0: 320, x1: 800, y0: 404, y1: 724 };
const KEPT: P = [628, 586];
const LATE: P = [440, 500];
const BACK: P = [78, 284];
/** Where each letter waits: the first letter on the left, the second on the right, on whichever road it takes. */
const PAD_X = { first: 196, second: 352 };
export const LANE_Y: Record<Road, number> = { short: 252, long: 100 };
/** How big a letter is in the street, and back by the post box after it is sent back, against its size on the mat. */
export const SMALL = 0.5;
export const BACK_SCALE = 0.42;

const ROUTE: Record<Road, P[]> = {
	short: curve([[112, LANE_Y.short], [330, LANE_Y.short + 2], [470, 266], [536, 300], SLOT], 10),
	long: curve([[112, LANE_Y.long], [330, 96], [520, 70], [690, 40], [830, 64], [868, 170], [828, 262], [700, 292], [606, 304], SLOT], 10),
};

/** The face of a letter, about its centre: paper, an address, a postage stamp, and a big round postmark over the stamp's edge. */
function letterArt() {
	const body = box(-120, -76, 120, 76, 4);
	const stamp: P[] = [];
	for (let i = 0; i <= 8; i++) stamp.push([66 + i * 5, i % 2 ? -66 : -63]);
	for (let i = 0; i <= 8; i++) stamp.push([108 + (i % 2 ? 3 : 0), -66 + i * 5.5]);
	for (let i = 0; i <= 8; i++) stamp.push([106 - i * 5, i % 2 ? -18 : -21]);
	for (let i = 0; i <= 8; i++) stamp.push([66 + (i % 2 ? -3 : 0), -20 - i * 5.5]);
	const address = [0, 1, 2].map((k) => stroke(curve([[-62, 14 + k * 20], [-20, 12 + k * 20], [12, 16 + k * 20], [52 - k * 16, 13 + k * 20]], 6), { w: 1.6, seed: 6101 + k, over: 0.4 })).join('');
	const ring = ellipse(-34, -26, 46, 46, 40);
	const inner = ellipse(-34, -26, 36, 36, 36);
	const waves = [0, 1, 2].map((k) => stroke(curve([[16, -46 + k * 14], [36, -50 + k * 14], [56, -42 + k * 14], [76, -48 + k * 14], [96, -42 + k * 14]], 5), { w: 1.2, seed: 6110 + k, over: 0.3 })).join('');
	return {
		body: shape(body),
		stamp: shape(stamp),
		ink: outline(body, { w: 1.8, heavy: 1.2, seed: 6120 }) + outline(stamp, { w: 0.9, seed: 6121 }) + address + stroke([[-108, 64], [108, 66]], { w: 0.6, seed: 6122, over: 0.4 }),
		stampTone: hatch(box(72, -60, 102, -26), 0.8, 3, 6123, { cluster: 3, skip: 0.2 }),
		postmark: outline(ring, { w: 2.2, heavy: 0.6, seed: 6124 }) + outline(inner, { w: 1.2, seed: 6125 }) + waves,
		shade: hatch([[-118, 76], [120, 76], [126, 84], [-112, 84]], 0.1, 2, 6126, { cluster: 4 }),
		number: pt([-34, -26]),
		mark: wash(ring, 6127, 1.5, 2),
	};
}

/** The Return to sender stamp: a boxed two-line stamp, slanted across the letter. */
function returnArt() {
	const frame = box(-92, -10, 70, 58, 6);
	return {
		ink: outline(frame, { w: 2.4, heavy: 0.4, seed: 6201 }) + outline(box(-86, -4, 64, 52, 4), { w: 1, seed: 6202 }) + stroke([[-80, 24], [-58, 24], [-64, 16]], { w: 1.8, seed: 6203, over: 0.2 }),
		lines: [pt([-6, 14]), pt([-6, 40])],
	};
}

function streetArt() {
	const kerbs = (road: Road, seed: number) => {
		const run = ROUTE[road].slice(0, -4);
		const side = (d: number) =>
			run.map((p, i) => {
				const a = run[Math.max(0, i - 1)] as P;
				const b = run[Math.min(run.length - 1, i + 1)] as P;
				const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d] as P;
			});
		const left = side(30);
		const right = side(-30);
		return {
			band: shape([...left, ...right.reverse()]),
			ink: line(left, { w: 1.4, heavy: 0.6, seed, over: 0.6 }) + line(side(-30), { w: 1.4, heavy: 0.6, seed: seed + 1, over: 0.6 }),
			dash: shape(run, false),
		};
	};
	const short = kerbs('short', 6301);
	const long = kerbs('long', 6311);
	const green: P[] = curve([[640, 104], [760, 92], [812, 150], [790, 236], [690, 252], [630, 214], [640, 104]], 6);
	const tree = (x: number, y: number, r: number, seed: number) => {
		const rim: P[] = Array.from({ length: 49 }, (_, i) => {
			const a = (i / 48) * Math.PI * 2;
			const bump = 1 + 0.12 * Math.abs(Math.sin(i * 0.8));
			return [x + Math.cos(a) * r * bump, y + Math.sin(a) * r * bump];
		});
		return { fill: shape(rim), ink: outline(rim, { w: 1.3, heavy: 1, seed }), tone: hatch(arc(x + r * 0.2, y + r * 0.2, r * 0.8, r * 0.8, -0.2, 2.2, 12).concat([[x, y]]), 0.6, 2.6, seed + 1, { cluster: 3, skip: 0.15 }) };
	};
	const trees = [tree(690, 150, 34, 6321), tree(756, 196, 28, 6331), tree(744, 128, 22, 6341)];
	return {
		roads: short.band + long.band,
		kerbs: short.ink + long.ink,
		dashes: short.dash + long.dash,
		green: shape(green),
		greenInk: outline(green, { w: 1.2, seed: 6351 }),
		greenTone: hatch(green, 0.3, 7, 6352, { cluster: 2, skip: 0.6, trim: 0.6 }),
		trees: { fill: trees.map((t) => t.fill).join(''), ink: trees.map((t) => t.ink).join(''), tone: trees.map((t) => t.tone).join('') },
		pencil: shape(ROUTE.short, false) + shape(ROUTE.long, false),
	};
}

/** The post box seen from above: a round cap with a rim and a knob. */
function postBoxArt() {
	const [x, y] = [72, 176];
	const cap = ellipse(x, y, 50, 50, 40);
	const rim = ellipse(x, y, 38, 38, 32);
	const knob = ellipse(x, y - 12, 8, 8, 14);
	const slot = box(x - 26, y + 10, x + 26, y + 20, 4);
	return {
		cap: shape(cap),
		wash: wash(cap, 6401, 1.5, 2),
		ink: outline(cap, { w: 2, heavy: 1.2, seed: 6402 }) + outline(rim, { w: 1.1, seed: 6403 }) + outline(knob, { w: 1.2, seed: 6404 }) + outline(slot, { w: 1.2, seed: 6406 }),
		slot: shape(slot),
		shadow: hatch(ellipse(x + 10, y + 12, 52, 50, 30), 0.9, 2.4, 6405, { cluster: 4, skip: 0.2 }),
	};
}

function hallArt() {
	const [x0, x1] = [440, 680];
	const wallLeft = box(0, WALL - 10, x0, WALL + 12);
	const wallRight = box(x1, WALL - 10, W, WALL + 12);
	const door = box(x0 + 4, WALL - 4, x1 - 4, WALL + 8);
	const slot = box(SLOT[0] - 46, WALL - 1, SLOT[0] + 46, WALL + 5, 2);
	const floor: P[] = [[0, WALL + 12], [W, WALL + 12], [W, H], [0, H]];
	const boards = Array.from({ length: 8 }, (_, k) => WALL + 64 + k * 52).map((y, k) => shape([[0, y], [W, y + (k % 2 ? 0.6 : -0.4)]], false)).join('');
	const mat = box(MAT.x0, MAT.y0, MAT.x1, MAT.y1, 8);
	const inner = box(MAT.x0 + 22, MAT.y0 + 22, MAT.x1 - 22, MAT.y1 - 22, 4);
	return {
		wall: shape(wallLeft) + shape(wallRight),
		wallTone: hatch(wallLeft, 0.8, 2.2, 6501, { cluster: 4 }) + hatch(wallRight, 0.8, 2.2, 6502, { cluster: 4 }),
		door: shape(door),
		slot: shape(slot),
		ink: outline(wallLeft, { w: 1.6, heavy: 1, seed: 6503 }) + outline(wallRight, { w: 1.6, heavy: 1, seed: 6504 }) + outline(door, { w: 1.5, heavy: 1, seed: 6505 }) + outline(slot, { w: 1.2, seed: 6506 }),
		floor: shape(floor),
		boards,
		mat: shape(mat),
		matInk: outline(mat, { w: 1.8, heavy: 1.3, seed: 6507 }) + outline(inner, { w: 1.1, seed: 6508 }),
		coir: hatch(inner, 1.2, 5.2, 6509, { cluster: 5, skip: 0.35, trim: 0.35 }) + hatch(inner, -0.4, 7, 6510, { cluster: 4, skip: 0.5, trim: 0.45 }),
		border: hatch(mat, 0.785, 2.6, 6511, { cluster: 6, skip: 0.1 }),
		matShade: hatch([[MAT.x0 + 6, MAT.y1], [MAT.x1 + 6, MAT.y1], [MAT.x1 + 10, MAT.y1 + 10], [MAT.x0 + 10, MAT.y1 + 10]], 0.1, 2, 6512, { cluster: 4 }),
	};
}

const fraction = (part: P[], whole: P[]) => Math.round((lengthOf(part) / lengthOf(whole)) * 1000) / 10;

/** A letter's whole trip for CSS offset-path: from its place in the street along its road to the letterbox, then onto the mat (and for the older letter, back out to the post box). */
function trip(which: 'first' | 'second', road: Road) {
	const route = ROUTE[road];
	const start: P = [PAD_X[which], LANE_Y[road]];
	const from = route.findIndex(([x]) => x > start[0] + 12);
	const toSlot: P[] = [start, ...route.slice(from)];
	if (which === 'second') {
		const all = [...toSlot, KEPT];
		return { path: shape(all, false), slot: fraction(toSlot, all) };
	}
	const land = [...toSlot, LATE];
	const all = [...land, SLOT, [300, 312] as P, BACK];
	return { path: shape(all, false), slot: fraction(toSlot, all), land: fraction(land, all) };
}

/** A box in the scene as CSS percentages, for a button laid over it. */
const spot = ([x, y]: P, w: number, h: number) => `left:${((x - w / 2) / W) * 100}%;top:${((y - h / 2) / H) * 100}%;width:${(w / W) * 100}%;height:${(h / H) * 100}%`;

/** The whole figure, frozen into postmark.art.ts. */
export function drawing() {
	const first = { short: trip('first', 'short'), long: trip('first', 'long') };
	const second = { short: trip('second', 'short'), long: trip('second', 'long') };
	return {
		width: at(W),
		height: at(H),
		box: [at(-124), at(-80), at(248), at(166)].join(' '),
		street: streetArt(),
		postBox: postBoxArt(),
		hall: hallArt(),
		letter: letterArt(),
		returned: returnArt(),
		kept: `translate(${at(KEPT[0])} ${at(KEPT[1])})`,
		journeys: {
			first: { short: { path: first.short.path, slot: first.short.slot, land: first.short.land ?? 100 }, long: { path: first.long.path, slot: first.long.slot, land: first.long.land ?? 100 } },
			second: { short: { path: second.short.path, slot: second.short.slot }, long: { path: second.long.path, slot: second.long.slot } },
		},
		pads: {
			first: { short: spot([PAD_X.first, LANE_Y.short], 240 * SMALL + 16, 152 * SMALL + 16), long: spot([PAD_X.first, LANE_Y.long], 240 * SMALL + 16, 152 * SMALL + 16) },
			second: { short: spot([PAD_X.second, LANE_Y.short], 240 * SMALL + 16, 152 * SMALL + 16), long: spot([PAD_X.second, LANE_Y.long], 240 * SMALL + 16, 152 * SMALL + 16) },
		},
		laneGap: ((LANE_Y.short - LANE_Y.long) / H) * 100,
		small: SMALL,
		backScale: BACK_SCALE,
		post: spot([72, 176], 120, 120),
	};
}
