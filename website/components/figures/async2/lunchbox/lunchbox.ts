// A kitchen at home at dawn with the recipe card on the fridge, and a school canteen with its counter, fryer and ticket rail; on the table, the lunch packed at home and an empty plate.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';

export const W = 1120;
export const H = 700;
const FLOOR = 680;
const TABLE = 560;
const COUNTER = 400;

const place = (pts: P[], ox: number, oy: number, k = 1): P[] => pts.map(([x, y]) => [ox + x * k, oy + y * k]);
const spot = ([x, y]: P, turn: number) => `transform: translate(${at(x)}px, ${at(y)}px) rotate(${turn}deg)`;

/** A dinosaur-shaped nugget, side on, drawn about its own centre. */
function nugget(ox: number, oy: number, k: number, flip: number, seed: number) {
	const body: P[] = curve(
		[[-34, 6], [-24, -4], [-12, -12], [4, -13], [16, -7], [24, -14], [34, -12], [37, -4], [28, 1], [22, 6], [20, 14], [12, 15], [10, 8], [-8, 8], [-10, 15], [-18, 15], [-20, 8], [-34, 6]],
		3,
	).map(([x, y]) => [ox + x * k * flip, oy + y * k]);
	const spikes = [[-16, -9], [-4, -13], [8, -11]].map(([x, y]) => place([[(x ?? 0) - 5, y ?? 0], [x ?? 0, (y ?? 0) - 9], [(x ?? 0) + 5, y ?? 0]], 0, 0).map(([px, py]): P => [ox + px * k * flip, oy + py * k]));
	const eye: P = [ox + 30 * k * flip, oy - 8 * k];
	return {
		fill: shape(body) + spikes.map((s) => shape(s)).join(''),
		ink: outline(body, { w: 1.6 * k, heavy: 1.2 * k, seed }) + spikes.map((s, i) => line(s, { w: 1.2 * k, seed: seed + 1 + i })).join('') + shape(ellipse(eye[0], eye[1], 2.4 * k, 2.4 * k, 8)),
		tone: hatch(body.filter((_, i) => i > body.length / 2), 0.9, 4 * k, seed + 5, { cluster: 3, skip: 0.3 }),
	};
}

function nuggets(spots: [number, number, number][], k: number, seed: number) {
	const all = spots.map(([x, y, flip], i) => nugget(x, y, k, flip, seed + i * 10));
	return { fill: all.map((n) => n.fill).join(''), ink: all.map((n) => n.ink).join(''), tone: all.map((n) => n.tone).join('') };
}

function groundArt() {
	const floor: P[] = [[0, FLOOR], [W, FLOOR], [W, H], [0, H]];
	return {
		ink: line([[0, FLOOR], [W / 2, FLOOR + 1.5], [W, FLOOR - 1]], { w: 2.4, heavy: 1, seed: 6001, over: 1 }),
		hatch: hatch(floor, 2.7, 9, 6002, { cluster: 4, skip: 0.45, trim: 0.5 }),
	};
}

/** Home: a fridge with the recipe card's magnet, a window with the sun just up, and a bit of worktop. */
function kitchenArt() {
	const wall = box(20, 40, 384, FLOOR);
	const fridge = box(56, 168, 236, FLOOR - 4, 14, 5);
	const window = box(262, 104, 362, 252, 3);
	const sun = Array.from({ length: 17 }, (_, i): P => [312 + Math.cos(Math.PI + (i / 16) * Math.PI) * 30, 252 + Math.sin(Math.PI + (i / 16) * Math.PI) * 30]);
	const rays = [0.2, 0.5, 0.8].map((t, i) => {
		const a = Math.PI + t * Math.PI;
		return stroke([[312 + Math.cos(a) * 38, 252 + Math.sin(a) * 38], [312 + Math.cos(a) * 52, 252 + Math.sin(a) * 52]], { w: 1.4, seed: 6110 + i, over: 0.3 });
	});
	const top = box(236, 430, 384, 446);
	const cupboard = box(244, 446, 380, FLOOR - 4, 2);
	return {
		wall: shape(wall),
		wallInk: outline(wall, { w: 2.2, heavy: 1.4, seed: 6100, centre: [200, 360] }),
		fridge: shape(fridge) + shape(top) + shape(cupboard),
		fridgeInk:
			outline(fridge, { w: 2.2, heavy: 1.6, seed: 6101, centre: [146, 420] }) +
			stroke([[60, 288], [232, 289]], { w: 1.3, seed: 6102, over: 0.3 }) +
			outline(box(212, 196, 222, 270, 4), { w: 1.2, seed: 6103 }) +
			outline(box(212, 312, 222, 430, 4), { w: 1.2, seed: 6104 }) +
			outline(top, { w: 1.6, heavy: 1, seed: 6105 }) +
			outline(cupboard, { w: 1.4, seed: 6106 }) +
			outline(ellipse(262, 520, 5, 5, 10), { w: 1, seed: 6107 }),
		fridgeTone: hatch([[200, 172], [232, 180], [232, FLOOR - 8], [200, FLOOR - 8]], 1.45, 3.6, 6108, { cluster: 4, skip: 0.2 }) + hatch(cupboard, 1.2, 6, 6109, { cluster: 4, skip: 0.45, trim: 0.5 }),
		window: shape(window),
		windowInk: outline(window, { w: 1.8, heavy: 1, seed: 6120 }) + stroke([[312, 106], [312, 250]], { w: 1.2, seed: 6121, over: 0.2 }) + stroke([[264, 178], [360, 178]], { w: 1.2, seed: 6122, over: 0.2 }) + line(sun, { w: 1.4, seed: 6123 }) + rays.join('') + stroke([[254, 254], [370, 254]], { w: 2, seed: 6124, over: 0.6 }),
		magnet: shape(ellipse(146, 318, 9, 9, 14)),
		magnetInk: outline(ellipse(146, 318, 9, 9, 14), { w: 1.2, seed: 6130 }),
		shadow: hatch(box(40, FLOOR + 2, 384, FLOOR + 14), 0.15, 3, 6131, { cluster: 4, skip: 0.3 }),
	};
}

/** The canteen: a tiled wall, the ticket rail with one empty clip, the counter, and the fryer. */
function canteenArt() {
	const wall = box(400, 40, 1100, FLOOR);
	const tiles = [
		...Array.from({ length: 8 }, (_, i) => shape([[404, 80 + i * 40], [1096, 80 + i * 40 + (i % 2) * 0.6]], false)),
		...Array.from({ length: 11 }, (_, i) => shape([[460 + i * 60, 44], [460 + i * 60 + 0.5, COUNTER]], false)),
	].join('');
	const counter = box(470, COUNTER, 1100, COUNTER + 26);
	const front = box(482, COUNTER + 26, 1100, 540);
	const fryer = box(868, 300, 1040, COUNTER, 4);
	const oil = ellipse(954, 302, 82, 9, 30);
	const basket = box(892, 268, 1016, 300, 3);
	return {
		wall: shape(wall),
		wallInk: outline(wall, { w: 2.2, heavy: 1.4, seed: 6200, centre: [750, 360] }),
		tiles,
		rail: stroke([[560, 118], [1070, 119]], { w: 3.4, heavy: 1, seed: 6201, over: 0.5 }) + [560, 1070].map((x, i) => stroke([[x, 108], [x, 130]], { w: 2, seed: 6202 + i, over: 0.2 })).join(''),
		clip: shape(box(690, 112, 710, 140, 2)),
		clipInk: outline(box(690, 112, 710, 140, 2), { w: 1.3, seed: 6205 }),
		counter: shape(counter) + shape(front),
		counterInk: outline(counter, { w: 2.2, heavy: 1.6, seed: 6206 }) + outline(front, { w: 1.6, heavy: 1, seed: 6207 }),
		counterTone: hatch(front, 0.25, 5, 6208, { cluster: 4, skip: 0.35, trim: 0.45 }),
		fryer: shape(fryer) + shape(basket),
		fryerInk:
			outline(fryer, { w: 2, heavy: 1.5, seed: 6210, centre: [954, 350] }) +
			outline(basket, { w: 1.3, seed: 6211 }) +
			[0, 1, 2, 3, 4, 5].map((k) => stroke([[904 + k * 20, 270], [904 + k * 20, 298]], { w: 0.8, seed: 6212 + k, over: 0.2 })).join('') +
			line([[894, 276], [852, 240]], { w: 3, heavy: 1, seed: 6220 }) +
			line([[894, 286], [856, 252]], { w: 1.4, seed: 6219 }) +
			outline(box(812, 226, 858, 250, 8), { w: 1.6, heavy: 1, seed: 6221 }) +
			outline(ellipse(910, 360, 9, 9, 12), { w: 1.2, seed: 6222 }) +
			outline(ellipse(944, 360, 9, 9, 12), { w: 1.2, seed: 6223 }),
		fryerTone: hatch([[1010, 304], [1040, 304], [1040, COUNTER], [1010, COUNTER]], 1.45, 3.2, 6224, { cluster: 4, skip: 0.15 }),
		oil: shape(oil),
		oilInk: outline(oil, { w: 1.2, seed: 6225 }),
		bubbles: [[900, 296, 6], [930, 290, 4], [972, 298, 7], [1000, 292, 5], [954, 296, 3]].map(([x, y, r], i) => outline(ellipse(x ?? 0, y ?? 0, r ?? 0, (r ?? 0) * 0.8, 10), { w: 1, seed: 6230 + i })).join(''),
		steam: [[920, 250], [960, 236], [1000, 252]].map(([x, y], i) => stroke(curve([[x ?? 0, y ?? 0], [(x ?? 0) - 10, (y ?? 0) - 24], [(x ?? 0) + 8, (y ?? 0) - 50], [(x ?? 0) - 6, (y ?? 0) - 76]], 5), { w: 1.6, seed: 6240 + i, over: 0.4 })).join(''),
		table: tableArt(),
	};
}

function tableArt() {
	const top = box(420, TABLE, 1100, TABLE + 18, 2);
	const legs = [box(446, TABLE + 18, 464, FLOOR), box(1060, TABLE + 18, 1078, FLOOR)];
	return {
		fill: shape(top) + legs.map((l) => shape(l)).join(''),
		ink: outline(top, { w: 2, heavy: 1.6, seed: 6300 }) + legs.map((l, i) => outline(l, { w: 1.6, heavy: 1, seed: 6301 + i })).join(''),
		tone: hatch(top, 0.1, 4, 6303, { cluster: 4, skip: 0.3 }) + hatch(box(420, FLOOR + 2, 1100, FLOOR + 14), 0.15, 3, 6304, { cluster: 4, skip: 0.3 }),
	};
}

/** The lunchbox from home, open on the table: lid up behind, the packed lunch inside, and the crumbs once it is eaten. */
function lunchboxArt() {
	const lid: P[] = [[454, 502], [646, 502], [636, 432], [464, 432]];
	const base = box(450, 500, 650, TABLE, 6, 4);
	const apple = ellipse(626, 490, 18, 17, 22);
	const packed = nuggets([[494, 490, 1], [568, 484, 1]], 1.05, 6400);
	const crumbs = [[490, 498], [512, 494], [540, 499], [574, 495], [598, 498]].map(([x, y]) => shape(ellipse(x ?? 0, y ?? 0, 3, 2, 6))).join('');
	const core: P[] = curve([[608, 500], [602, 488], [612, 478], [604, 468], [614, 466], [624, 468], [616, 478], [626, 488], [620, 500]], 3);
	return {
		lid: shape(lid),
		lidInk: outline(lid, { w: 1.6, heavy: 1, seed: 6410 }) + outline(place(lid, 0, 0).map(([x, y]): P => [x + (x < 550 ? 10 : -10), y + (y > 470 ? -4 : 8)]), { w: 0.8, seed: 6411 }),
		lidTone: hatch(lid, 1.3, 5, 6412, { cluster: 4, skip: 0.3 }),
		packed: packed.fill + shape(apple),
		packedInk: packed.ink + outline(apple, { w: 1.4, heavy: 1, seed: 6420 }) + stroke([[618, 470], [622, 456]], { w: 1.6, seed: 6421, over: 0.2 }) + line(curve([[622, 460], [634, 452], [642, 458]], 3), { w: 1, seed: 6422 }),
		packedTone: packed.tone + hatch(ellipse(626, 494, 12, 10, 12), 1, 3, 6423, { cluster: 3 }),
		crumbs,
		core: shape(core),
		coreInk: outline(core, { w: 1.2, seed: 6430 }) + stroke([[614, 466], [616, 456]], { w: 1.4, seed: 6431, over: 0.2 }),
		base: shape(base),
		baseInk: outline(base, { w: 2, heavy: 1.6, seed: 6440, centre: [550, 530] }) + stroke([[470, 516], [630, 516]], { w: 0.9, seed: 6441, over: 0.3 }) + outline(box(536, 522, 564, 534, 3), { w: 1.2, seed: 6442 }),
		baseTone: hatch(box(600, 504, 646, 556), 1.4, 3.4, 6443, { cluster: 4, skip: 0.2 }),
	};
}

/** The plate, drawn about its own centre, with the helping that lands on it. */
function plateArt() {
	const rim = ellipse(0, 0, 92, 17, 40);
	const well = ellipse(0, 1, 62, 10, 32);
	const helping = nuggets([[-44, -14, 1], [12, -22, -1], [50, -10, 1]], 1.2, 6500);
	return {
		rim: shape(rim),
		ink: outline(rim, { w: 2, heavy: 1.4, seed: 6510, centre: [0, -10] }) + outline(well, { w: 1, seed: 6511 }),
		tone: hatch([[-92, 2], [92, 2], [60, 16], [-60, 16]], 0.1, 3, 6512, { cluster: 4, skip: 0.2 }),
		helping: helping.fill,
		helpingInk: helping.ink,
		helpingTone: helping.tone,
		helpingWash: wash(box(-84, -40, 94, 6, 12), 6513, 3, 5),
		hit: shape(box(-120, -110, 120, 40)),
	};
}

/** The recipe card, drawn about its own centre: a ruled index card with a little nugget sketch. */
function cardArt() {
	const card = box(-78, -52, 78, 52, 3);
	const sketch = nuggets([[42, 20, 1]], 0.55, 6600);
	return {
		card: shape(card),
		ink: outline(card, { w: 1.7, heavy: 1.1, seed: 6610 }) + stroke(curve([[-64, 14], [-52, 8], [-42, 16], [-30, 8], [-18, 14], [-8, 10], [2, 14]], 4), { w: 1.1, seed: 6611, over: 0.3 }) + stroke(curve([[-64, 32], [-50, 26], [-38, 34], [-24, 28], [-10, 32]], 4), { w: 1.1, seed: 6612, over: 0.3 }) + sketch.ink,
		fill: sketch.fill,
		ruled: [-12, 4, 22, 40].map((y) => shape([[-70, y], [70, y + 0.4]], false)).join(''),
		title: [at(-10), at(-20)] as const,
	};
}

/** The whole figure, frozen into lunchbox.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		ground: groundArt(),
		kitchen: kitchenArt(),
		canteen: canteenArt(),
		lunchbox: lunchboxArt(),
		plate: { ...plateArt(), table: spot([890, 548], 0), counter: spot([716, 392], 0) },
		card: { ...cardArt(), fridge: spot([146, 378], -4), rail: spot([700, 186], 3) },
		route: shape(curve([[236, 380], [330, 330], [460, 250], [600, 200]], 6), false),
	};
}
