// A snow globe on a shelf: the maker's house and fir tree on a snowy hill, and Santa with his workshop glued in on his own little stand from another set.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { seeded } from '../../ink/ink.ts';

export const W = 640;
export const H = 500;
const C: P = [320, 236];
const R = 214;
const CHORD = 370;
const HALF = Math.sqrt(R * R - (CHORD - C[1]) ** 2);

/** The hill inside the glass, from one side of the dome's foot to the other. */
const HILL: P[] = curve([[C[0] - HALF, CHORD], [150, 336], [220, 326], [300, 334], [380, 340], [470, 334], [C[0] + HALF, CHORD]], 8);

/** A snow cap: an open run lifted a little above the surface it lies on, thickened later by --snow. */
const lift = (pts: P[], by = 3): string => shape(pts.map(([x, y]): P => [x, y - by]), false);

function glass() {
	const dome = arc(C[0], C[1], R, R, Math.PI - Math.asin((CHORD - C[1]) / R), Math.PI * 2 + Math.asin((CHORD - C[1]) / R), 80);
	const water: P[] = [...dome, [C[0] + HALF, CHORD], [C[0] - HALF, CHORD]];
	const glint = arc(C[0], C[1], R - 22, R - 22, Math.PI * 1.08, Math.PI * 1.32, 14);
	const glint2 = arc(C[0], C[1], R - 34, R - 34, Math.PI * 1.12, Math.PI * 1.2, 8);
	const glint3 = arc(C[0], C[1], R - 18, R - 18, Math.PI * 1.78, Math.PI * 1.86, 8);
	return {
		water: shape(water),
		ink: line(dome, { w: 2, heavy: 1.2, seed: 6001, centre: C }),
		glints: line(glint, { w: 1.6, seed: 6002 }) + line(glint2, { w: 1.2, seed: 6003 }) + line(glint3, { w: 1.2, seed: 6005 }),
		hit: shape(ellipse(C[0], C[1], R + 6, R + 6, 40)),
	};
}

function base() {
	const top: P[] = [[C[0] - HALF - 14, CHORD], [C[0] + HALF + 14, CHORD]];
	const body: P[] = [[C[0] - HALF - 14, CHORD], [C[0] + HALF + 14, CHORD], [C[0] + HALF + 44, 470], [C[0] - HALF - 44, 470]];
	const lip = box(C[0] - HALF - 20, CHORD - 6, C[0] + HALF + 20, CHORD + 8, 4);
	const plaque: P[] = [[C[0] - 80, 432], ...curve([[C[0] - 78, 404], [C[0] - 68, 396], [C[0] + 68, 396], [C[0] + 78, 404]], 4), [C[0] + 80, 432]];
	const shelf = line([[0, 471], [W, 472]], { w: 1.8, heavy: 1, seed: 6110, over: 0.4 });
	return {
		wood: shape(body) + shape(lip),
		ink: outline(body, { w: 1.6, heavy: 1.1, seed: 6101, centre: [C[0], 420] }) + outline(lip, { w: 1.3, seed: 6102 }) + line(top, { w: 0.8, seed: 6103 }),
		shelf,
		grain: hatch(body, 0.06, 4.2, 6104, { cluster: 4, skip: 0.4, trim: 0.5 }),
		plaque: shape(plaque),
		plaqueInk: outline(plaque, { w: 1.2, seed: 6105 }),
		name: [at(C[0]), at(422)] as P,
		snowLabel: [at(C[0]), at(458)] as P,
		shadow: hatch([[60, 472], [W - 60, 472], [W - 90, 492], [90, 492]], 0.12, 2.6, 6106, { cluster: 4, skip: 0.3 }),
	};
}

/** The maker's own pieces: the hill, a cottage with a pitched roof, a chimney, and a fir tree. */
function maker() {
	const hill: P[] = [...HILL, [C[0] + HALF, CHORD], [C[0] - HALF, CHORD]];
	const walls = box(150, 272, 254, 330);
	const roof: P[] = [[138, 276], [202, 214], [266, 276]];
	const roofBand: P[] = [[138, 276], [202, 214], [266, 276], [254, 278], [202, 228], [150, 278]];
	const chimney = box(226, 222, 242, 252);
	const door = box(192, 296, 212, 330, 3);
	const win = box(160, 286, 182, 306);
	const win2 = box(222, 286, 244, 306);
	const tree: P[] = [[300, 334], [318, 300], [310, 300], [326, 272], [318, 272], [332, 246], [346, 272], [338, 272], [354, 300], [346, 300], [364, 334]];
	const trunk = box(326, 334, 338, 344);
	const caps = [
		lift([[140, 274], [202, 213], [264, 274]], 2),
		lift([[226, 222], [242, 222]], 1),
		lift([[320, 268], [332, 247], [344, 268]], 1),
	].join('');
	return {
		hill: shape(hill),
		hillInk: line(HILL, { w: 1.3, heavy: 0.7, seed: 6201 }),
		hillTone: hatch([[180, 350], [300, 344], [360, 356], [300, 366], [200, 366]], 0.1, 3, 6202, { cluster: 3, skip: 0.4 }),
		walls: shape(walls),
		roof: shape(roofBand),
		roofLine: shape(roof),
		ink:
			outline(walls, { w: 1.4, heavy: 1, seed: 6203, centre: [202, 300] }) +
			outline(roofBand, { w: 1.4, heavy: 0.8, seed: 6204 }) +
			outline(chimney, { w: 1.2, seed: 6205 }) +
			outline(door, { w: 1.1, seed: 6206 }) +
			outline(win, { w: 1, seed: 6207 }) +
			outline(win2, { w: 1, seed: 6208 }) +
			stroke([[171, 286], [171, 306]], { w: 0.7, seed: 6209, over: 0.2 }) +
			stroke([[233, 286], [233, 306]], { w: 0.7, seed: 6210, over: 0.2 }) +
			outline(tree, { w: 1.3, heavy: 0.8, seed: 6211 }) +
			outline(trunk, { w: 1, seed: 6212 }),
		wallTone: hatch([[230, 278], [254, 278], [254, 330], [230, 330]], 1.2, 2.6, 6213, { cluster: 3, skip: 0.2 }),
		chimney: shape(chimney),
		tree: shape(tree) + shape(trunk),
		treeTone: hatch(tree, 1.1, 2.6, 6214, { cluster: 3, skip: 0.25 }),
		caps,
	};
}

/** The ground a falling flake lands on, sampled across the glass: the hill, and the top of Santa's stand where it stands. */
const FLOOR_STEP = 8;
const FLOOR_FROM = Math.ceil(C[0] - HALF + 6);
function groundAt(x: number): number {
	if (x > 334 && x < 506) return 342;
	const next = HILL.findIndex(([hx]) => hx >= x);
	const b = HILL[Math.max(0, next)] ?? HILL[0] ?? C;
	const a = HILL[Math.max(0, next - 1)] ?? b;
	const t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
	return a[1] + (b[1] - a[1]) * t - 2;
}

/** Loose flakes, each lying on the ground until a shake lifts it, with its own size, sinking speed and sway. */
function flakes() {
	const rnd = seeded(6300);
	const span = 2 * HALF - 12;
	return Array.from({ length: 64 }, (_, id) => {
		const x = FLOOR_FROM + rnd() * span;
		const r = 1.6 + rnd() * rnd() * 3.4;
		return {
			id,
			x: at(x),
			y: at(groundAt(x) - r),
			r: at(r),
			sink: Math.round(120 + rnd() * 80),
			sway: Math.round((1.5 + rnd() * 2.5) * 10) / 10,
			phase: Math.round(rnd() * 62) / 10,
		};
	});
}

/** The inside of the glass in figure units: where flakes may go, and the ground under them. */
function bowl() {
	const floor: number[] = [];
	for (let x = FLOOR_FROM; x <= C[0] + HALF - 6; x += FLOOR_STEP) floor.push(at(groundAt(x)));
	return { cx: at(C[0]), cy: at(C[1]), r: at(R - 6), width: at(W), floorFrom: at(FLOOR_FROM), floorStep: at(FLOOR_STEP), floor };
}

/** A tag outside the glass with a pencil lead line to the roof it names. */
function roofTag(x: number, y: number, to: P, seed: number) {
	const tag = box(x - 40, y - 18, x + 40, y + 16, 5);
	const from: P = [to[0] < x ? x - 40 : x + 40, y];
	return {
		paper: shape(tag),
		ink: outline(tag, { w: 1.2, heavy: 0.7, seed }),
		lead: shape(curve([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 10], to], 6), false),
		dot: shape(ellipse(to[0], to[1], 2.4, 2.4, 10)),
		x: at(x),
		y: at(y + 6),
	};
}

/** Santa's set from another box: a round stand, his little workshop with its own roof, and Santa with his sack. */
function santa() {
	const stand = ellipse(420, 344, 92, 13, 36);
	const rim: P[] = [...arc(420, 344, 92, 13, 0, Math.PI, 18), [328, 370], ...arc(420, 370, 92, 13, Math.PI, 0, 18).slice(1), [512, 344]];
	const rimFront: P[] = [...arc(420, 344, 92, 13, 0, Math.PI, 18), ...arc(420, 370, 92, 13, Math.PI, 0, 18)];
	const hut = box(346, 300, 404, 344);
	const roof: P[] = [[334, 304], [375, 256], [416, 304], [406, 306], [375, 270], [344, 306]];
	const door = box(366, 314, 384, 344, 2);
	const wreath = ellipse(375, 292, 6, 6, 14);
	const sack: P[] = curve([[480, 300], [486, 282], [498, 270], [510, 280], [512, 300], [506, 322], [490, 330], [480, 318], [480, 300]], 5);
	const suit: P[] = curve([[448, 296], [440, 312], [440, 330], [446, 340], [478, 340], [484, 330], [484, 312], [476, 296], [448, 296]], 5);
	const trim = box(440, 333, 484, 340, 3);
	const belt = box(441, 317, 483, 323);
	const buckle = box(457, 315, 467, 325, 1);
	const face = ellipse(462, 285, 10, 10, 20);
	const beard: P[] = curve([[451, 284], [450, 296], [456, 306], [462, 310], [468, 306], [474, 296], [473, 284], [468, 291], [462, 292], [456, 291], [451, 284]], 4);
	const hat: P[] = curve([[451, 273], [456, 262], [468, 254], [480, 260], [484, 270], [476, 264], [472, 273]], 4);
	const brim = box(449, 269, 475, 276, 3);
	const pompom = ellipse(484, 272, 4.5, 4.5, 12);
	const boots = [ellipse(452, 343, 8, 4, 14), ellipse(472, 343, 8, 4, 14)];
	const arm = line([[476, 302], [486, 296]], { w: 2, seed: 6422 });
	const caps = [
		lift([[336, 302], [375, 255], [414, 302]], 2),
		lift([[454, 265], [460, 258], [468, 254], [478, 258]], 1),
		lift(arc(498, 283, 13, 13, Math.PI * 1.1, Math.PI * 1.85, 8), 1),
		lift([[446, 296], [452, 293], [472, 293], [478, 296]], 1),
	].join('');
	return {
		stand: shape(stand),
		rim: shape(rim),
		standInk: outline(stand, { w: 1.2, seed: 6401 }) + line(rimFront.slice(19), { w: 1.3, heavy: 0.8, seed: 6402 }) + line([[328, 344], [328, 370]], { w: 1.1, seed: 6403 }) + line([[512, 344], [512, 370]], { w: 1.1, seed: 6404 }),
		hut: shape(hut),
		roof: shape(roof),
		hutInk: outline(hut, { w: 1.3, heavy: 0.9, seed: 6405, centre: [375, 322] }) + outline(roof, { w: 1.3, heavy: 0.8, seed: 6406 }) + outline(door, { w: 1, seed: 6407 }),
		planks: hatch(roof, 0.85, 3, 6416, { cluster: 3, skip: 0.2 }),
		wreath: shape(wreath),
		wreathInk: outline(wreath, { w: 1.6, seed: 6408 }),
		sack: shape(sack),
		sackInk: outline(sack, { w: 1.3, heavy: 0.8, seed: 6409 }) + stroke([[492, 274], [500, 280], [506, 272]], { w: 1, seed: 6410, over: 0.2 }),
		sackTone: hatch(sack, 1.2, 2.4, 6411, { cluster: 3, skip: 0.3 }),
		suit: shape(suit) + shape(hat),
		white: shape(trim) + shape(beard) + shape(brim) + shape(pompom),
		face: shape(face),
		dark: shape(belt) + boots.map((b) => shape(b)).join(''),
		buckle: shape(buckle),
		bodyInk:
			outline(suit, { w: 1.4, heavy: 0.9, seed: 6412, centre: [462, 320] }) +
			outline(hat, { w: 1.2, seed: 6413 }) +
			outline(face, { w: 1.1, seed: 6414 }) +
			outline(beard, { w: 1.1, seed: 6415 }) +
			outline(brim, { w: 1, seed: 6417 }) +
			outline(trim, { w: 1, seed: 6418 }) +
			outline(pompom, { w: 1, seed: 6419 }) +
			outline(buckle, { w: 0.9, seed: 6420 }) +
			arm +
			[457, 467].map((x) => shape(ellipse(x, 282, 1.4, 1.7, 8))).join(''),
		caps,
		name: [at(420), at(363)] as P,
		tag: roofTag(574, 214, [376, 262], 6430),
	};
}

export function drawing() {
	return {
		width: at(W),
		height: at(H),
		designWidth: W,
		glass: glass(),
		base: base(),
		maker: maker(),
		tag: roofTag(66, 196, [196, 222], 6500),
		bowl: bowl(),
		flakes: flakes(),
		santa: santa(),
	};
}
