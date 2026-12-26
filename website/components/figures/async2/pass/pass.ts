// A restaurant kitchen's pass seen front-on: the ticket rail, the steel shelf under two heat lamps, the bin at its far end, and your table across the room.
import { arc, at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';

export const W = 680;
export const H = 400;
const FLOOR = 382;
const SHELF = { x0: 92, x1: 452, top: 226, lip: 238 };
const RAIL = { x0: 64, x1: 452, y: 30 };
const BIN = { x0: 10, x1: 74, top: 296 };
const TABLE = { x0: 500, x1: 668, top: 300, hem: 348 };
/** Where a plate stands: coming up on the shelf, at the shelf's two ends, on your table, and in the bin. */
export const SPOTS = {
	rise: [262, SHELF.top] as P,
	right: [444, SHELF.top] as P,
	left: [96, SHELF.top] as P,
	table: [582, TABLE.top] as P,
	bin: [50, BIN.top + 30] as P,
};
/** The rail's first ticket hook and the gap to the next. */
const HOOK = { x: 82, step: 92 };

const loop = (pts: P[]): P[] => {
	const first = pts[0];
	return first ? [...pts, first] : pts;
};

function wallArt() {
	const tiles = [
		...[34, 68, 136, 170, 204].map((y, i) => shape([[6, y], [236, y + (i % 2 ? 0.4 : -0.4)], [466, y]], false)),
		...Array.from({ length: 13 }, (_, k) => {
			const x = 18 + k * 36;
			return [0, 1, 2, 3, 4, 5].map((r) => shape([[x + (r % 2) * 18, r * 34], [x + (r % 2) * 18, r * 34 + 34]], false)).join('');
		}),
	].join('');
	const dado = line([[470, 250], [580, 249], [680, 250]], { w: 1.1, seed: 4104, over: 0.6 });
	const frame = box(536, 70, 640, 160, 2);
	const hills = curve([[544, 146], [566, 120], [588, 136], [610, 112], [632, 140]], 4);
	const picture = outline(frame, { w: 1.4, heavy: 1, seed: 4110 }) + outline(box(546, 80, 630, 150), { w: 0.7, seed: 4111 }) + line(hills, { w: 0.8, seed: 4112 }) + line(loop(ellipse(574, 100, 7, 7, 14)), { w: 0.7, seed: 4113 }) + stroke([[588, 58], [536, 70]], { w: 0.6, seed: 4114, over: 0.2 }) + stroke([[588, 58], [640, 70]], { w: 0.6, seed: 4115, over: 0.2 });
	return {
		paper: shape(box(0, 0, W, H)),
		tiles,
		tone: hatch(box(470, 250, W, FLOOR), 2.3, 6, 4102, { cluster: 4, skip: 0.55, trim: 0.5 }) + hatch(box(548, 82, 628, 148), 0.4, 3, 4108, { cluster: 3, skip: 0.5, trim: 0.4 }),
		ink:
			line([[470, 0], [471, FLOOR]], { w: 2, heavy: 1, seed: 4103, over: 0.8 }) +
			line([[478, 0], [478, FLOOR]], { w: 0.8, seed: 4105, over: 0.4 }) +
			dado +
			picture +
			line([[0, FLOOR], [W / 2, FLOOR + 1], [W, FLOOR]], { w: 1.8, heavy: 1, seed: 4106, over: 1 }),
		floor: hatch(box(0, FLOOR, W, H), 2.8, 5, 4107, { cluster: 4, skip: 0.4, trim: 0.45 }),
		pencil: shape([[SHELF.x0 - 40, SHELF.top], [W, SHELF.top]], false) + shape([[0, TABLE.top], [W, TABLE.top]], false),
	};
}

function lampArt() {
	return [210, 370].map((x, i) => {
		const shade: P[] = [[x - 22, 150], [x + 22, 150], [x + 44, 182], [x - 44, 182]];
		const bulb = arc(x, 182, 18, 9, 0, Math.PI, 12);
		return {
			fill: shape(shade),
			ink: stroke([[x, 0], [x + 0.6, 150]], { w: 1.1, seed: 4200 + i, over: 0.2 }) + outline(shade, { w: 1.5, heavy: 1.1, seed: 4202 + i, centre: [x, 160] }) + line(bulb, { w: 1, seed: 4204 + i }) + line(ellipse(x, 150, 22, 4, 18), { w: 0.8, seed: 4206 + i }),
			tone: hatch([[x + 4, 151], [x + 22, 150], [x + 44, 182], [x + 14, 182]], 1.1, 2, 4208 + i, { cluster: 3, skip: 0.1 }) + hatch(shade, -0.5, 3.4, 4220 + i, { cluster: 3, skip: 0.3, trim: 0.4 }),
			glow: [196, 208].map((y, k) => stroke(curve([[x - 30 + k * 6, y], [x, y + 3], [x + 30 - k * 6, y]], 4), { w: 0.6, seed: 4210 + i * 3 + k, over: 0.2 })).join(''),
		};
	});
}

function railArt() {
	const { x0, x1, y } = RAIL;
	const bar = box(x0, y - 5, x1, y + 6, 2);
	const brackets = [x0 + 6, x1 - 6].map((x, i) => outline([[x - 5, y - 28], [x + 5, y - 28], [x + 4, y - 4], [x - 4, y - 4]], { w: 1.1, seed: 4302 + i })).join('');
	return {
		fill: shape(bar),
		ink: outline(bar, { w: 1.5, heavy: 1.1, seed: 4301 }) + brackets + line([[x0 + 4, y + 1], [x1 - 4, y + 1.5]], { w: 0.6, seed: 4304, over: 0.4 }),
		tone: hatch(box(x0, y + 1, x1, y + 6), 0.2, 1.6, 4305, { cluster: 4, skip: 0.2 }),
	};
}

function shelfArt() {
	const { x0, x1, top, lip } = SHELF;
	const slab = box(x0, top, x1, lip);
	const front = box(x0 + 10, lip, x1 - 6, FLOOR);
	const seams = [180, 270, 360].map((x, i) => line([[x, lip + 4], [x + 0.5, FLOOR - 16]], { w: 0.7, seed: 4410 + i, over: 0.3 })).join('');
	return {
		fill: shape(slab) + shape(front),
		ink: outline(slab, { w: 1.7, heavy: 1.3, seed: 4401, centre: [(x0 + x1) / 2, top] }) + outline(front, { w: 1.4, heavy: 1, seed: 4402 }) + seams + line([[x0 + 12, FLOOR - 14], [x1 - 8, FLOOR - 14]], { w: 1, seed: 4403, over: 0.4 }),
		tone: hatch(box(x0 + 10, lip, x1 - 6, lip + 14), 0.1, 1.5, 4404, { cluster: 4, skip: 0.15 }) + hatch(front, 1.45, 4.5, 4405, { cluster: 3, skip: 0.45, trim: 0.5 }),
		shine: [130, 300].map((x, i) => stroke([[x, top + 4], [x + 40, top + 4]], { w: 0.7, seed: 4406 + i, over: 0.2 })).join(''),
	};
}

function binArt() {
	const { x0, x1, top } = BIN;
	const body: P[] = [[x0, top], [x1, top], [x1 - 6, FLOOR], [x0 + 6, FLOOR]];
	const lid: P[] = [[x1 - 2, top - 2], [x1 + 4, top - 8], [x0 + 30, top - 58], [x0 + 22, top - 54]];
	return {
		fill: shape(body) + shape(lid),
		ink:
			outline(body, { w: 1.6, heavy: 1.2, seed: 4501, centre: [(x0 + x1) / 2, top + 30] }) +
			outline(lid, { w: 1.3, heavy: 0.9, seed: 4502 }) +
			line(ellipse((x0 + x1) / 2, top, (x1 - x0) / 2, 5, 22), { w: 1.2, seed: 4503 }) +
			stroke([[x0 + 22, FLOOR - 4], [x0 + 40, FLOOR - 4]], { w: 2.2, seed: 4504, over: 0.2 }),
		tone: hatch([[x0 + 34, top + 6], [x1, top + 6], [x1 - 6, FLOOR], [x0 + 38, FLOOR]], 1.2, 2.4, 4505, { cluster: 3, skip: 0.15 }) + hatch(ellipse((x0 + x1) / 2, top + 1, 26, 3.5, 16), 0.1, 1.2, 4506, { cluster: 3 }),
	};
}

function tableArt() {
	const { x0, x1, top, hem } = TABLE;
	const cloth: P[] = curve([[x0 - 4, top], [x1 + 4, top], [x1 + 8, hem - 4], [x1 - 24, hem + 2], [(x0 + x1) / 2, hem - 2], [x0 + 24, hem + 2], [x0 - 8, hem - 4], [x0 - 4, top]], 4);
	const legs = [x0 + 30, x1 - 30].map((x, i) => outline(box(x - 4, hem, x + 4, FLOOR - 2), { w: 1.1, seed: 4602 + i })).join('');
	const folds = [x0 + 34, (x0 + x1) / 2, x1 - 34].map((x, i) => stroke(curve([[x, top + 10], [x + 3, top + 26], [x - 1, hem - 4]], 3), { w: 0.7, seed: 4610 + i, over: 0.3 })).join('');
	const fork: P[] = [[TABLE.x0 + 18, top - 2], [TABLE.x0 + 44, top - 3]];
	const knife: P[] = [[TABLE.x1 - 44, top - 3], [TABLE.x1 - 14, top - 2]];
	return {
		fill: shape(cloth) + shape(box(x0 + 26, hem, x0 + 34, FLOOR - 2)) + shape(box(x1 - 34, hem, x1 - 26, FLOOR - 2)),
		ink: outline(cloth, { w: 1.6, heavy: 1.2, seed: 4601, centre: [(x0 + x1) / 2, top] }) + legs + folds + stroke(fork, { w: 1.6, seed: 4620, over: 0.2 }) + stroke(knife, { w: 1.6, seed: 4621, over: 0.2 }),
		tone: hatch([[x1 - 40, top + 4], [x1 + 4, top + 4], [x1 + 8, hem - 4], [x1 - 24, hem + 2]], 1.25, 2.4, 4630, { cluster: 3, skip: 0.15 }) + hatch(ellipse((x0 + x1) / 2, FLOOR + 3, 86, 5, 22), 0.1, 2.2, 4631, { cluster: 4, skip: 0.2 }),
		wash: wash(ellipse(SPOTS.table[0], top - 12, 62, 22, 24), 4640, 2, 4),
	};
}

/** One plate, drawn about the middle of its foot, with each dish that can sit on it. */
function plateArt() {
	const rim = ellipse(0, -7, 50, 9, 32);
	const well = ellipse(0, -8, 32, 5, 24);
	const plate = {
		fill: shape(rim),
		ink: outline(rim, { w: 1.4, heavy: 1.1, seed: 4701, centre: [0, -12] }) + line(well, { w: 0.7, seed: 4702 }) + line(arc(0, -5, 44, 7, 0.15, Math.PI - 0.15, 14), { w: 0.6, seed: 4703 }),
		tone: hatch([[10, -2], [48, -6], [40, 0], [10, 2]], 0.2, 1.4, 4704, { cluster: 3 }),
	};
	const meat: P[] = curve([[-30, -12], [-20, -24], [4, -27], [26, -22], [32, -13], [16, -8], [-12, -7], [-30, -12]], 4);
	const steak = {
		fill: shape(meat),
		ink: outline(meat, { w: 1.4, heavy: 1, seed: 4711, centre: [0, -16] }) + [-14, -2, 10].map((x, i) => stroke([[x - 6, -11], [x + 6, -23]], { w: 1.6, seed: 4712 + i, over: 0.2 })).join('') + stroke(curve([[22, -24], [28, -34], [34, -38]], 3), { w: 0.9, seed: 4716, over: 0.3 }) + outline(ellipse(32, -38, 4, 2.5, 10), { w: 0.8, seed: 4717 }),
		tone: hatch([[6, -24], [26, -22], [32, -13], [16, -8], [4, -9]], 1.1, 1.8, 4718, { cluster: 3, skip: 0.1 }),
	};
	const bowl: P[] = [[-34, -18], ...arc(0, -18, 34, 20, 0, Math.PI, 16).reverse(), [34, -18]];
	const surface = ellipse(0, -18, 32, 5, 24);
	const soup = {
		fill: shape(bowl),
		food: shape(surface),
		ink: outline(bowl, { w: 1.4, heavy: 1.1, seed: 4721, centre: [0, -12] }) + line(loop(ellipse(0, -18, 34, 6, 26)), { w: 1.1, seed: 4722 }) + [-12, 2, 16].map((x, i) => stroke(curve([[x, -28], [x - 5, -38], [x + 3, -48], [x - 2, -58]], 4), { w: 0.8, seed: 4723 + i, over: 0.3 })).join(''),
		tone: hatch([[8, -14], [34, -16], [24, -4], [6, -1]], 1.2, 1.8, 4726, { cluster: 3, skip: 0.1 }),
	};
	const rolls = [[-14, -15, 17, 11], [13, -17, 16, 12]].map(([x, y, rx, ry]) => curve([[(x ?? 0) - (rx ?? 0), y ?? 0], ...arc(x ?? 0, y ?? 0, rx ?? 0, ry ?? 0, Math.PI, Math.PI * 2, 10), [(x ?? 0) + (rx ?? 0), (y ?? 0) + 4], [(x ?? 0) - (rx ?? 0), (y ?? 0) + 4]], 2));
	const bread = {
		fill: rolls.map((r) => shape(r)).join(''),
		ink: rolls.map((r, i) => outline(r, { w: 1.3, heavy: 1, seed: 4731 + i })).join('') + [-18, -10, 9, 17].map((x, i) => stroke([[x - 3, -24 + (i % 2)], [x + 3, -20]], { w: 0.8, seed: 4735 + i, over: 0.2 })).join(''),
		tone: hatch([[0, -22], [29, -20], [29, -9], [0, -9]], 1.1, 1.8, 4740, { cluster: 3, skip: 0.1 }),
	};
	const stubBox = box(40, -34, 70, -6, 1);
	const stub = {
		fill: shape(stubBox),
		ink: outline(stubBox, { w: 0.9, seed: 4750 }),
		text: pt([55, -15]),
	};
	return { plate, steak, soup, bread, stub };
}

/** A paper ticket hanging from its clip, drawn about the clip; the order is written on it as real text. */
function ticketArt() {
	const edge: P[] = [[-34, 4], [34, 4], [34, 92], ...Array.from({ length: 9 }, (_, k): P => [34 - (k + 1) * 7.5, 92 + (k % 2 ? 0 : 4)]), [-34, 92]];
	return {
		fill: shape(edge),
		ink: outline(edge, { w: 1, heavy: 0.7, seed: 4801 }) + outline(box(-9, -6, 9, 8, 2), { w: 1.2, seed: 4802 }) + [70, 78].map((y, i) => stroke([[-24, y], [10 - i * 12, y + 0.5]], { w: 0.6, seed: 4803 + i, over: 0.3 })).join(''),
		clip: shape(box(-9, -6, 9, 8, 2)),
		number: pt([0, 36]),
		dish: pt([0, 60]),
	};
}

/** The whole figure, frozen into pass.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		spots: {
			rise: pt(SPOTS.rise),
			right: pt(SPOTS.right),
			left: pt(SPOTS.left),
			table: pt(SPOTS.table),
			bin: pt(SPOTS.bin),
		},
		hook: { x: at(HOOK.x), step: at(HOOK.step), y: at(RAIL.y) },
		wall: wallArt(),
		lamps: lampArt(),
		rail: railArt(),
		shelf: shelfArt(),
		bin: binArt(),
		table: tableArt(),
		dishes: plateArt(),
		ticket: ticketArt(),
	};
}
