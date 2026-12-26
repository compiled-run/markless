// A street seen from across the road: shopfronts with four corners and their street signs, two lanes, a taxi seen side-on, and your map pin.
import { at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { CORNERS } from './model.ts';

export const W = 680;
export const H = 372;
const WALK = { top: 196, kerb: 220 };
const ROAD = { far: 220, near: 352 };
/** The wheel line of each lane: the kerb lane first, then the near one. */
export const LANES = [284, 334];
/** Each corner's x, 130 apart so a taxi from the left edge at 260 a second reaches them in 1, 1.5, 2 and 2.5 seconds. */
export const SPOTS = [150, 280, 410, 540];
export const START = -110;
export const AWAY = 800;
export const HOME = 46;
const GAP = 26;

const loop = (pts: P[]): P[] => {
	const first = pts[0];
	return first ? [...pts, first] : pts;
};

type Block = { x0: number; x1: number; top: number; seed: number };

function blockArt({ x0, x1, top, seed }: Block) {
	const front = box(x0, top, x1, WALK.top);
	const cols = Math.max(1, Math.floor((x1 - x0 - 16) / 30));
	const step = (x1 - x0) / cols;
	const windows = Array.from({ length: cols }, (_, c) =>
		[top + 16, top + 52, top + 88]
			.filter((y) => y + 24 < WALK.top - 50)
			.map((y) => box(x0 + c * step + 8, y, x0 + c * step + step - 8, y + 24)),
	).flat();
	const shop = box(x0 + 8, WALK.top - 44, x1 - 8, WALK.top - 4);
	const awning: P[] = [[x0 + 4, WALK.top - 50], [x1 - 4, WALK.top - 50], [x1 - 10, WALK.top - 40], [x0 + 10, WALK.top - 40]];
	return {
		fill: shape(front),
		ink:
			outline(front, { w: 1.4, heavy: 1, seed, centre: [(x0 + x1) / 2, top] }) +
			outline(shop, { w: 1, seed: seed + 5 }) +
			outline(awning, { w: 1.1, seed: seed + 6 }) +
			stroke([[x0 + 6, top + 6], [x1 - 6, top + 6.5]], { w: 0.7, seed: seed + 7, over: 0.4 }),
		tone:
			windows.map((win, i) => hatch(win, 0.9, 2.2, seed + 40 + i, { cluster: 3, skip: 0.3, trim: 0.3 })).join('') +
			hatch(awning, 1.57, 2.4, seed + 8, { cluster: 3, skip: 0.1 }) +
			hatch(box(x1 - 14, top, x1, WALK.top), 1.2, 3, seed + 9, { cluster: 3, skip: 0.3 }),
		glass: shape(shop),
		frames: windows.map((win) => shape(win)).join(''),
	};
}

function streetArt() {
	const edges = [0, ...SPOTS.flatMap((x) => [x - GAP, x + GAP]), W];
	const tops = [44, 22, 60, 30, 50, 16];
	const blocks = Array.from({ length: SPOTS.length + 1 }, (_, i): Block => ({
		x0: edges[i * 2] ?? 0,
		x1: edges[i * 2 + 1] ?? W,
		top: tops[i] ?? 90,
		seed: 5100 + i * 100,
	})).map(blockArt);
	const lanes = SPOTS.map((x, i) => {
		const far: P[] = [[x - GAP + 4, WALK.top], [x - 6, 60]];
		const farR: P[] = [[x + GAP - 4, WALK.top], [x + 6, 60]];
		return line(far, { w: 0.9, seed: 5600 + i }) + line(farR, { w: 0.9, seed: 5610 + i });
	}).join('');
	const dashes = Array.from({ length: 12 }, (_, k) => stroke([[k * 60 + 10, 309], [k * 60 + 40, 309.5]], { w: 2, seed: 5620 + k, over: 0.2 })).join('');
	return {
		sky: shape(box(0, 0, W, H)),
		blocks: blocks.map((b) => b.fill).join(''),
		blockInk: blocks.map((b) => b.ink).join('') + lanes,
		blockTone: blocks.map((b) => b.tone).join(''),
		glass: blocks.map((b) => b.glass).join(''),
		frames: blocks.map((b) => b.frames).join(''),
		walk: shape(box(0, WALK.top, W, WALK.kerb)),
		road: shape(box(0, ROAD.far, W, ROAD.near)),
		ink:
			line([[0, WALK.top], [W / 2, WALK.top + 0.5], [W, WALK.top]], { w: 1.2, seed: 5701, over: 0.6 }) +
			line([[0, WALK.kerb], [W / 2, WALK.kerb + 1], [W, WALK.kerb]], { w: 1.8, heavy: 1, seed: 5702, over: 0.8 }) +
			line([[0, ROAD.near], [W / 2, ROAD.near - 0.5], [W, ROAD.near]], { w: 1.8, heavy: 1, seed: 5703, over: 0.8 }) +
			dashes,
		tone: hatch(box(0, WALK.kerb, W, WALK.kerb + 8), 0.05, 1.6, 5704, { cluster: 4, skip: 0.2 }) + hatch(box(0, ROAD.near, W, H), 2.7, 5, 5705, { cluster: 4, skip: 0.4, trim: 0.45 }),
		pencil: SPOTS.map((x) => shape([[x, 78], [x, ROAD.near]], false)).join(''),
	};
}

/** A street sign on its pole at each corner, its name written on the plate as real text. */
function signArt() {
	return SPOTS.map((x, i) => {
		const plate = box(x - 30, 78, x + 30, 104, 3);
		return {
			fill: shape(plate),
			ink: outline(plate, { w: 1.3, heavy: 0.9, seed: 5800 + i }) + stroke([[x + 0.5, 104], [x, WALK.top + 12]], { w: 2, seed: 5810 + i, over: 0.2 }),
			text: pt([x, 97]),
		};
	});
}

/** A taxi seen from the side, facing right, drawn about the middle of its wheel line. */
function taxiArt() {
	const body: P[] = curve([[-64, -10], [-62, -30], [-38, -34], [-26, -54], [20, -56], [36, -36], [62, -30], [66, -12], [60, -6], [-60, -6], [-64, -10]], 4);
	const glass: P[][] = [
		[[-22, -36], [-14, -51], [-4, -51], [-4, -36]],
		[[2, -36], [2, -51], [17, -51], [28, -36]],
	];
	const sign = box(-25, -74, 25, -56, 2);
	const checks = Array.from({ length: 10 }, (_, k): P[] => box(-54 + k * 11, -26, -48.5 + k * 11, -20)).filter((_, k) => k % 2 === 0);
	const wheels = [-38, 38].map((x) => ellipse(x, -4, 11, 11, 20));
	return {
		fill: shape(body) + shape(sign),
		glass: glass.map((g) => shape(g)).join(''),
		ink:
			outline(body, { w: 1.6, heavy: 1.2, seed: 5901, centre: [0, -30] }) +
			glass.map((g, i) => outline(g, { w: 1, seed: 5902 + i })).join('') +
			outline(sign, { w: 1.1, seed: 5904 }) +
			stroke([[-1, -36], [-1, -10]], { w: 0.8, seed: 5905, over: 0.2 }) +
			stroke([[8, -30], [14, -30]], { w: 1.2, seed: 5906, over: 0.2 }) +
			outline(ellipse(60, -24, 3, 3, 10), { w: 0.8, seed: 5907 }),
		checks: checks.map((c) => shape(c)).join(''),
		wheels: wheels.map((w) => shape(w)).join(''),
		wheelInk: wheels.map((w, i) => outline(w, { w: 1.3, heavy: 0.8, seed: 5910 + i }) + outline(ellipse(i ? 38 : -38, -4, 4, 4, 10), { w: 0.8, seed: 5912 + i })).join(''),
		tone: hatch([[10, -34], [62, -30], [66, -12], [60, -6], [20, -6]], 1.15, 2.3, 5920, { cluster: 3, skip: 0.15 }),
		shadow: hatch(ellipse(0, 4, 62, 4, 20), 0.1, 1.8, 5921, { cluster: 4, skip: 0.2 }),
		sign: pt([0, -60.5]),
	};
}

/** Your map pin, drawn about its point on the pavement, with a reach wide enough to grab. */
function pinArt() {
	const head: P[] = curve([[0, 0], [-14, -30], [-20, -50], [-12, -66], [0, -70], [12, -66], [20, -50], [14, -30], [0, 0]], 5);
	return {
		fill: shape(head),
		ink: outline(head, { w: 1.6, heavy: 1.1, seed: 6001, centre: [0, -40] }) + line(loop(ellipse(0, -48, 7, 7, 14)), { w: 1.2, seed: 6002 }),
		hole: shape(ellipse(0, -48, 7, 7, 14)),
		tone: hatch([[4, -64], [18, -54], [14, -32], [2, -8]], 1.2, 2, 6003, { cluster: 3, skip: 0.1 }),
		shadow: hatch(ellipse(4, 2, 12, 3, 14), 0.1, 1.4, 6004, { cluster: 3 }),
		reach: shape(ellipse(0, -36, 32, 44, 20)),
	};
}

/** The whole figure, frozen into taxi.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		spots: SPOTS.map(at),
		lanes: LANES.map(at),
		start: at(START),
		away: at(AWAY),
		home: at(HOME),
		walk: at(WALK.top + 2),
		corners: CORNERS.map((corner) => corner.id),
		street: streetArt(),
		signs: signArt(),
		taxi: taxiArt(),
		pin: pinArt(),
	};
}
