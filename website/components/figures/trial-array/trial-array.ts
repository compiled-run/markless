// Trial drawings for "An array changes with the methods you know": a tracklist card, a queue at a door, a train with a shed, a bookshelf and a letter rack with its bag.
import { ellipse, jitter, roundRect } from '../ink/desk.ts';
import { hatch, line, outline, type P, pathOf, resample, wash } from '../ink/ink.ts';
import { pencil } from '../ink/plane.ts';
import { QUEUE, SHELF, TILES, TRACKS, TRAIN, type Track } from './model.ts';

const r1 = (n: number) => Math.round(n * 10) / 10;
const box = (x0: number, y0: number, x1: number, y1: number, r: number, seed: number, amount = 0.8): P[] => jitter(resample(roundRect(x0, y0, x1, y1, r), 6, true), seed, amount);
const quad = (pts: P[], seed: number, amount = 0.8): P[] => jitter(resample(pts, 6, true), seed, amount);
const shadow = (pts: P[], dx: number, dy: number): P[] => pts.map(([x, y]) => [x + dx, y + dy]);
const slots = (first: number, step: number, n: number) => Array.from({ length: n }, (_, i) => first + i * step);

function tracklist() {
	const W = 600;
	const H = 318;
	const card = box(70, 14, 530, 298, 5, 6101, 1);
	const back = shadow(card, 9, 10);
	const spine = box(70, 14, 108, 298, 5, 6102, 0.6);
	const top = 100;
	const row = 33;
	const rows = Array.from({ length: TRACKS.cap }, (_, i) => {
		const y = top + i * row;
		const blob: P[] = [[146, y - 21], [470, y - 23], [474, y + 7], [144, y + 8]];
		return { i, y, wash: wash(blob, 6200 + i, 1.2, 3) };
	});
	const strikes = Object.fromEntries(
		TRACKS.pool.map((song, i) => {
			const end = 150 + song.length * 10.4 + 10;
			const pts: P[] = Array.from({ length: 12 }, (_, k) => [142 + ((end - 142) * k) / 11, -7 + Math.sin(k * 1.3 + i) * 1.4] as P);
			const len = Math.round(end - 142 + 8);
			return [song, { d: line(pts, { w: 2, seed: 6300 + i, over: 1 }), path: pathOf(pts.map(([x, y]) => [r1(x), r1(y)] as P)), len }];
		}),
	);
	return {
		width: W,
		height: H,
		shadow: pathOf(back, true),
		shadowHatch: hatch(back, -0.5, 2.6, 6103, { cluster: 4, skip: 0.3 }),
		card: pathOf(card, true),
		spine: pathOf(spine, true),
		spineHatch: hatch(spine, 1.2, 3, 6104, { cluster: 3, skip: 0.2 }),
		ink: outline(card, { w: 1.8, heavy: 1.4, seed: 6105 }) + line([[108, 16], [108, 296]], { w: 1.2, seed: 6106, over: 0 }),
		rules: rows.map((r, i) => line([[120, r.y + 9], [512, r.y + 10]], { w: 0.7, seed: 6110 + i, over: 0 })).join(''),
		pencil: pencil([[40, 14], [560, 13]], 6120) + pencil([[530, -2], [532, 312]], 6121),
		title: { x: 126, y: 56 },
		indexX: 128,
		songX: 150,
		rows,
		strikes,
	};
}

/** A bust stands this wide in the queue, in drawing units; its image is drawn by the cast script. */
const BUST = 96;

function queue() {
	const W = 600;
	const H = 296;
	const floor = 236;
	const at = slots(200, 86, QUEUE.cap);
	const wall: P[] = [[6, 80], [92, 80], [92, floor], [6, floor]];
	const bricks: string[] = [];
	for (let k = 0, y = 98; y < floor - 4; y += 19, k++) {
		bricks.push(line([[8, y], [90, y + 0.6]], { w: 0.6, seed: 6400 + k, over: 0 }));
		for (let x = k % 2 === 0 ? 30 : 18; x < 90; x += 26) bricks.push(line([[x, y - 18], [x + 0.4, y]], { w: 0.55, seed: 6440 + k * 7 + x, over: 0 }));
	}
	const opening: P[] = [[92, 118], [152, 118], [152, floor], [92, floor]];
	const lintel = box(86, 104, 158, 118, 2, 6403, 0.6);
	const spots = at.map((x, i) => ({ x, ink: outline(ellipse(x, 274, 24, 10, 28), { w: 1, seed: 6500 + i }) }));
	const track: Track = { slots: at, entry: 0, exit: 49, hop: 34, lift: {} };
	return {
		width: W,
		height: H,
		bust: BUST,
		floor,
		track,
		pencil: pencil([[0, floor + 1], [600, floor - 1]], 6410) + pencil([[152, 70], [153, floor + 6]], 6411),
		floorInk: line([[92, floor], [596, floor + 1]], { w: 1.4, heavy: 1, seed: 6412, over: 1 }),
		floorHatch: hatch([[96, floor + 2], [596, floor + 2], [596, floor + 12], [96, floor + 12]], 0.5, 3, 6413, { cluster: 4, skip: 0.4 }),
		opening: pathOf(quad(opening, 6414), true),
		dark: hatch(opening, 0.9, 2.2, 6415, { cluster: 5, skip: 0.05 }) + hatch(opening, -0.6, 2.8, 6416, { cluster: 4, skip: 0.15 }),
		jamb: line([[152, 118], [153, floor]], { w: 1.5, heavy: 1, seed: 6417 }),
		lintel: { fill: pathOf(lintel, true), ink: outline(lintel, { w: 1.3, seed: 6418 }) },
		wall: {
			fill: pathOf(quad(wall, 6419, 0.6), true),
			ink: outline(quad(wall, 6419, 0.6), { w: 1.6, heavy: 1.2, seed: 6420 }),
			bricks: bricks.join(''),
			shade: hatch([[70, 82], [90, 82], [90, floor - 2], [70, floor - 2]], -1.1, 2.4, 6421, { cluster: 4, skip: 0.2 }),
		},
		spots,
		people: QUEUE.pool.map((name) => ({ id: name, src: `/examples/ink/${name.toLowerCase()}.svg` })),
	};
}

function engine() {
	const boiler = box(22, 132, 94, 178, 10, 6601, 0.6);
	const cab = box(88, 100, 124, 180, 2, 6602, 0.6);
	const roof = box(82, 94, 130, 102, 2, 6603, 0.5);
	const window = box(97, 110, 115, 130, 2, 6604, 0.4);
	const chimney: P[] = [[34, 132], [36, 112], [30, 104], [52, 104], [46, 112], [48, 132]];
	const dome = ellipse(64, 132, 9, 9, 18).filter(([, y]) => y <= 132);
	const catcher: P[] = [[22, 180], [8, 198], [26, 198]];
	const wheels = [
		{ c: [54, 186] as P, r: 15 },
		{ c: [86, 186] as P, r: 15 },
		{ c: [24, 192] as P, r: 8 },
	];
	const parts = [boiler, cab, roof, window];
	return {
		fill: [boiler, cab, roof].map((p) => pathOf(p, true)).join(''),
		wheelFill: wheels.map((w) => pathOf(ellipse(w.c[0], w.c[1], w.r, w.r, 28), true)).join(''),
		ink:
			parts.map((p, i) => outline(p, { w: 1.5, heavy: 1.2, seed: 6610 + i })).join('') +
			outline(quad(chimney, 6620, 0.4), { w: 1.4, seed: 6621 }) +
			line(dome, { w: 1.3, seed: 6622 }) +
			outline(catcher, { w: 1.2, seed: 6623 }) +
			wheels.map((w, i) => outline(ellipse(w.c[0], w.c[1], w.r, w.r, 28), { w: 1.4, heavy: 1, seed: 6630 + i }) + outline(ellipse(w.c[0], w.c[1], 2.4, 2.4, 10), { w: 0.9, seed: 6640 + i })).join('') +
			line([[54, 186], [86, 186]], { w: 1.6, seed: 6650 }) +
			line([[14, 180], [130, 181]], { w: 1.5, heavy: 1, seed: 6651 }) +
			line([[124, 172], [134, 172]], { w: 1.6, seed: 6652, over: 0 }),
		shade: hatch([[24, 162], [92, 162], [92, 177], [26, 177]], -0.9, 2.2, 6660, { cluster: 4, skip: 0.15 }) + hatch(window, 0.8, 2, 6661, { cluster: 3 }),
		smoke: [ellipse(44, 88, 8, 6, 20), ellipse(58, 74, 11, 8, 22), ellipse(78, 62, 13, 9, 24)].map((e, i) => outline(e, { w: 0.8, seed: 6670 + i })).join(''),
	};
}

/** One carriage drawn at the origin; each is placed by its own transform. Its label sits at (`labelX`, `labelY`). */
function carriage() {
	const body = box(0, 132, 64, 178, 3, 6701, 0.6);
	const roof: P[] = [[-2, 132], [6, 124], [58, 124], [66, 132]];
	const wheels = [16, 48].map((x) => ellipse(x, 187, 10, 10, 24));
	return {
		fill: pathOf(body, true) + pathOf(quad(roof, 6702, 0.4), true),
		wheelFill: wheels.map((w) => pathOf(w, true)).join(''),
		ink:
			outline(body, { w: 1.5, heavy: 1.2, seed: 6703 }) +
			outline(quad(roof, 6702, 0.4), { w: 1.3, seed: 6704 }) +
			wheels.map((w, i) => outline(w, { w: 1.3, heavy: 1, seed: 6710 + i })).join('') +
			[16, 48].map((x, i) => outline(ellipse(x, 187, 2.2, 2.2, 10), { w: 0.8, seed: 6715 + i })).join('') +
			line([[-9, 172], [0, 172]], { w: 1.6, seed: 6720, over: 0 }) +
			outline(ellipse(-10, 172, 2.4, 2.4, 10), { w: 0.9, seed: 6721 }),
		shade: hatch([[2, 166], [62, 166], [62, 177], [2, 177]], -0.9, 2.3, 6722, { cluster: 4, skip: 0.15 }),
		labelX: 32,
		labelY: 157,
	};
}

function train() {
	const W = 660;
	const H = 240;
	const at = slots(140, 72, TRAIN.cap);
	const shed = box(566, 104, 654, 206, 1, 6801, 0.7);
	const gable: P[] = [[560, 106], [610, 72], [660, 106]];
	const planks = [584, 602, 620, 638].map((x, i) => line([[x, 108], [x + 0.6, 204]], { w: 0.6, seed: 6810 + i, over: 0 })).join('');
	const track: Track = { slots: at, entry: 578, exit: 578, hop: 84, lift: { splice: 92 } };
	return {
		width: W,
		height: H,
		track,
		pencil: pencil([[0, 199], [660, 198]], 6802) + pencil([[566, 60], [566, 214]], 6803),
		rails: line([[6, 199], [654, 200]], { w: 1.6, heavy: 1, seed: 6804 }) + line([[6, 204], [654, 205]], { w: 1, seed: 6805 }),
		sleepers: Array.from({ length: 30 }, (_, i) => line([[10 + i * 22, 205], [16 + i * 22, 212]], { w: 1.6, seed: 6820 + i, over: 0 })).join(''),
		ground: hatch([[6, 212], [654, 212], [654, 222], [6, 222]], 0.4, 3.2, 6806, { cluster: 4, skip: 0.45 }),
		engine: engine(),
		carriage: carriage(),
		cargo: TRAIN.pool.map((id) => ({ id })),
		index: at.map((x, i) => ({ x: x + 32, i })),
		indexY: 236,
		shed: {
			fill: pathOf(shed, true) + pathOf(quad(gable, 6807, 0.4), true),
			ink: outline(shed, { w: 1.6, heavy: 1.3, seed: 6808 }) + outline(quad(gable, 6807, 0.4), { w: 1.5, heavy: 1, seed: 6809 }) + planks,
			shade: hatch([[630, 108], [652, 108], [652, 204], [630, 204]], -1, 2.3, 6830, { cluster: 4, skip: 0.15 }),
		},
	};
}

const HEIGHTS: Record<string, number> = { Emma: 128, Dune: 146, Ulysses: 150, Beloved: 136, Kim: 114, Hamlet: 140, Ivanhoe: 132 };

function shelf() {
	const W = 600;
	const H = 262;
	const base = 212;
	const width = 50;
	const at = slots(84, 58, SHELF.cap);
	const board = box(40, base, 560, base + 14, 2, 6901, 0.6);
	const brackets = [70, 530].map((x, i) => quad([[x - 12, base + 14], [x + 12, base + 14], [x, base + 40]], 6905 + i, 0.4));
	const track: Track = { slots: at, entry: 0, exit: 0, hop: 48, lift: {} };
	return {
		width: W,
		height: H,
		base,
		track,
		pencil: pencil([[20, base], [580, base - 1]], 6902) + pencil([[60, 40], [540, 39]], 6903),
		board: { fill: pathOf(board, true), ink: outline(board, { w: 1.6, heavy: 1.3, seed: 6904 }) + brackets.map((b, i) => outline(b, { w: 1.3, seed: 6910 + i })).join('') },
		boardShade: hatch([[44, base + 15], [556, base + 15], [556, base + 22], [44, base + 22]], -0.4, 2.6, 6915, { cluster: 4, skip: 0.3 }) + brackets.map((b, i) => hatch(b, -1, 2.2, 6916 + i, { cluster: 3 })).join(''),
		index: at.map((x, i) => ({ x: x + width / 2, i })),
		indexY: base + 34,
		books: SHELF.pool.map((title, i) => {
			const h = HEIGHTS[title]!;
			const spine = box(0, base - h, width, base, 3, 6920 + i * 5, 0.7);
			const band = (y: number, k: number) => line([[3, y], [width - 3, y + 0.5]], { w: 0.8, seed: 6921 + i * 5 + k, over: 0 });
			return {
				id: title,
				h,
				fill: pathOf(spine, true),
				ink: outline(spine, { w: 1.4, heavy: 1.1, seed: 6922 + i * 5 }) + band(base - h + 14, 0) + band(base - 16, 1),
				shade: hatch([[width - 12, base - h + 2], [width - 2, base - h + 2], [width - 2, base - 2], [width - 12, base - 2]], -1.2, 2.3, 6924 + i * 5, { cluster: 3, skip: 0.15 }),
				tx: width / 2 - 2,
				ty: base - h / 2,
			};
		}),
	};
}

function tiles() {
	const W = 640;
	const H = 236;
	const base = 178;
	const size = 58;
	const at = slots(40, 66, TILES.cap);
	const rack: P[] = [[22, base - 4], [520, base - 4], [528, base + 26], [16, base + 26]];
	const bagBody: P[] = [[562, 140], [548, 150], [532, 172], [530, 196], [542, 212], [576, 216], [610, 212], [622, 196], [620, 172], [604, 150], [590, 140]];
	const neck: P[] = [[550, 112], [558, 118], [566, 111], [576, 117], [586, 110], [594, 117], [602, 111], [592, 140], [562, 140]];
	const tile = box(0, base - size, size, base, 6, 7001, 0.5);
	const track: Track = { slots: at, entry: 547, exit: 547, hop: 74, lift: { push: 92, pop: 92 } };
	return {
		width: W,
		height: H,
		base,
		size,
		track,
		pencil: pencil([[0, base - 4], [640, base - 5]], 7002) + pencil([[576, 70], [576, 226]], 7003),
		rack: {
			fill: pathOf(quad(rack, 7004, 0.5), true),
			ink: outline(quad(rack, 7004, 0.5), { w: 1.6, heavy: 1.3, seed: 7005 }) + line([[24, base + 2], [520, base + 2.6]], { w: 0.8, seed: 7006, over: 0 }),
			shade: hatch([[20, base + 16], [526, base + 16], [528, base + 25], [18, base + 25]], -0.3, 2.4, 7007, { cluster: 4, skip: 0.25 }),
		},
		index: at.map((x, i) => ({ x: x + size / 2, i })),
		indexY: base + 20,
		tile: {
			fill: pathOf(tile, true),
			ink: outline(tile, { w: 1.4, heavy: 1.2, seed: 7008 }),
			shade: hatch([[size - 10, base - size + 3], [size - 2, base - size + 3], [size - 2, base - 2], [size - 10, base - 2]], -1.2, 2.2, 7009, { cluster: 3, skip: 0.15 }),
			lx: size / 2,
			ly: base - size / 2 + 12,
		},
		pieces: TILES.pool.map((id) => ({ id, letter: TILES.label[id]! })),
		bag: {
			mouth: pathOf(ellipse(576, 114, 24, 6, 24), true),
			mouthInk: outline(ellipse(576, 114, 24, 6, 24), { w: 1.1, seed: 7010 }),
			fill: pathOf(quad(bagBody, 7011, 0.6), true) + pathOf(quad(neck, 7012, 0.4), true),
			ink: outline(quad(bagBody, 7011, 0.6), { w: 1.6, heavy: 1.3, seed: 7013 }) + outline(quad(neck, 7012, 0.4), { w: 1.3, seed: 7014 }) + line([[556, 138], [576, 142], [598, 137]], { w: 1.4, seed: 7015 }) + line([[580, 142], [588, 158], [584, 170]], { w: 0.9, seed: 7016 }) + line([[580, 142], [572, 160], [576, 168]], { w: 0.9, seed: 7018 }),
			shade: hatch([[598, 148], [618, 174], [619, 198], [608, 210], [592, 212]], -1, 2.3, 7017, { cluster: 4, skip: 0.15 }) + hatch([[562, 128], [592, 128], [590, 138], [564, 138]], 0.3, 2, 7019, { cluster: 3 }),
		},
	};
}

/** Every trial drawing, frozen into trial-array.art.ts. */
export function drawing() {
	return { tracklist: tracklist(), queue: queue(), train: train(), shelf: shelf(), tiles: tiles() };
}
