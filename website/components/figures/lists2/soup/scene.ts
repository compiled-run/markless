// A café table for four seen from the front and a little above: four chairs and seat numbers that never move, four made-up diners, the four dishes the waiter brought, and the waiter's notepad.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { DINERS, DISHES, type DinerId, type Dish } from './model.ts';

export const SEAT = 120;
export const W = SEAT * DINERS.length;
export const H = 236;
/** The far edge of the table top, where each diner's body disappears behind it. */
const BACK = 128;
const FRONT = 196;
const CX = SEAT / 2;
/** Nothing is drawn above the sundae's cherry, so the frame starts here. */
const CROP = 30;

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];

function tableArt() {
	const top: P[] = [[8, BACK], [W - 8, BACK], [W, FRONT], [0, FRONT]];
	const face: P[] = [[0, FRONT], [W, FRONT], [W, FRONT + 12], [0, FRONT + 12]];
	const chairs = DINERS.map((_, k) => box(SEAT * k + 22, 46, SEAT * k + SEAT - 22, BACK + 2, 14));
	const legs = [[18, FRONT + 12], [W - 18, FRONT + 12]].map(([x], i) => stroke([[x as number, FRONT + 12], [(x as number) + (i ? 4 : -4), H - 4]], { w: 4, seed: 6110 + i, over: 0.2 })).join('');
	return {
		chairs: chairs.map((c) => shape(c)).join(''),
		chairInk: chairs.map((c, k) => outline(c, { w: 1.6, heavy: 1, seed: 6120 + k })).join(''),
		chairTone: chairs.map((c, k) => hatch(c, 1.2, 6, 6130 + k, { cluster: 4, skip: 0.45, trim: 0.4 })).join(''),
		top: shape(top),
		face: shape(face),
		ink: outline(top, { w: 2, heavy: 1.4, seed: 6101, centre: [W / 2, 160] }) + outline(face, { w: 1.6, heavy: 1.2, seed: 6102 }) + legs,
		tone: hatch(face, 0.1, 3.2, 6103, { cluster: 5, skip: 0.15 }) + hatch([[30, FRONT + 14], [W - 30, FRONT + 14], [W - 60, H - 6], [60, H - 6]], 2.6, 4.5, 6104, { cluster: 4, skip: 0.45, trim: 0.5 }),
		seats: DINERS.map((_, k) => at(SEAT * k + CX)),
		seatY: at(FRONT + 34),
	};
}

type Look = { head: number; rx: number; ry: number; shoulders: number; seed: number };

const LOOKS: Record<DinerId, Look> = {
	gus: { head: 74, rx: 19, ry: 21, shoulders: 44, seed: 6300 },
	ana: { head: 70, rx: 16, ry: 20, shoulders: 37, seed: 6400 },
	ben: { head: 66, rx: 18, ry: 22, shoulders: 46, seed: 6500 },
	dot: { head: 96, rx: 15, ry: 16, shoulders: 28, seed: 6600 },
};

/** Head, neck, shoulders down to the table edge and two forearms resting on the table. */
function body(look: Look) {
	const { head: cy, rx, ry, shoulders: s, seed } = look;
	const neck = cy + ry - 2;
	const top = neck + 10;
	const torso: P[] = curve([[CX - 8, neck], [CX - s + 6, top], [CX - s, top + 10], [CX - s + 2, BACK + 4], [CX + s - 2, BACK + 4], [CX + s, top + 10], [CX + s - 6, top], [CX + 8, neck]], 4);
	const arm = (side: number): P[] => [[CX + side * (s - 6), BACK - 6], [CX + side * (s + 2), BACK - 2], [CX + side * (s - 2), 150], [CX + side * (s - 16), 156], [CX + side * (s - 18), 148], [CX + side * (s - 12), BACK + 2]];
	const face = ellipse(CX, cy, rx, ry, 28);
	const fill = shape(torso) + shape(box(CX - 6, neck - 6, CX + 6, neck + 4)) + shape(face) + shape(arm(-1)) + shape(arm(1));
	const ink =
		outline(torso, { w: 1.5, heavy: 1, seed: seed + 1, centre: [CX, top + 20] }, false) +
		outline(face, { w: 1.4, heavy: 0.9, seed: seed + 2 }) +
		line(loop(arm(-1)), { w: 1.3, heavy: 0.8, seed: seed + 3 }) +
		line(loop(arm(1)), { w: 1.3, heavy: 0.8, seed: seed + 4 }) +
		stroke([[CX - 6, neck - 4], [CX - 6, neck + 3]], { w: 1, seed: seed + 5, over: 0.2 }) +
		stroke([[CX + 6, neck - 4], [CX + 6, neck + 3]], { w: 1, seed: seed + 6, over: 0.2 });
	const tone = hatch([[CX + s - 14, top + 2], [CX + s, top + 10], [CX + s - 2, BACK], [CX + s - 16, BACK]], 1.1, 3, seed + 7, { cluster: 3, skip: 0.2, trim: 0.3 });
	const eyes = [CX - rx * 0.4, CX + rx * 0.4].map((x, i) => shape(ellipse(x, cy - 2, 1.8, 2.3, 8)) + stroke([[x - 4, cy - 8 + i * 0.6], [x + 4, cy - 8.6]], { w: 1, seed: seed + 8 + i, over: 0.2 })).join('');
	const calm = stroke(curve([[CX - 6, cy + 8], [CX, cy + 11], [CX + 6, cy + 8]], 3), { w: 1.1, seed: seed + 10, over: 0.2 });
	const frown = stroke(curve([[CX - 6, cy + 11], [CX, cy + 8], [CX + 6, cy + 11]], 3), { w: 1.2, seed: seed + 11, over: 0.2 });
	const brows = [-1, 1].map((side, i) => stroke([[CX + side * rx * 0.15, cy - 10], [CX + side * rx * 0.7, cy - 13]], { w: 1.4, seed: seed + 12 + i, over: 0.2 })).join('');
	const qx = CX - rx - 10;
	const qy = cy - ry - 4;
	const hook = curve([[qx - 5, qy - 6], [qx - 2, qy - 12], [qx + 4, qy - 11], [qx + 5, qy - 5], [qx, qy - 1], [qx, qy + 4]], 5);
	const huh = {
		wash: wash(ellipse(CX, cy - 2, rx + 16, ry + 14, 16), seed + 14, 3, 6),
		ink: frown + brows + stroke(hook, { w: 2, seed: seed + 15, over: 0.2 }) + shape(ellipse(qx, qy + 9, 1.8, 1.8, 8)),
	};
	return { cy, neck, top, fill, ink, tone, eyes, calm, huh };
}

/** An old man: bald, white tufts over the ears, round glasses, a big white moustache and a cardigan. */
function gus() {
	const look = LOOKS.gus;
	const b = body(look);
	const tuft = (side: number): P[] => curve([[CX + side * 14, b.cy - 12], [CX + side * 24, b.cy - 14], [CX + side * 26, b.cy - 4], [CX + side * 23, b.cy + 4], [CX + side * 18, b.cy + 2]], 4);
	const lens = (x: number) => ellipse(x, b.cy - 2, 6, 6, 16);
	const tash: P[] = curve([[CX - 13, b.cy + 6], [CX - 6, b.cy + 2], [CX, b.cy + 4], [CX + 6, b.cy + 2], [CX + 13, b.cy + 6], [CX + 6, b.cy + 10], [CX, b.cy + 8], [CX - 6, b.cy + 10], [CX - 13, b.cy + 6]], 3);
	const vee = stroke([[CX - 14, b.top - 2], [CX, b.top + 18], [CX + 14, b.top - 2]], { w: 1.2, seed: 6320, over: 0.3 });
	return {
		fill: b.fill + shape(tuft(-1)) + shape(tuft(1)) + shape(tash),
		ink: b.ink + line(tuft(-1), { w: 1.1, seed: 6321 }) + line(tuft(1), { w: 1.1, seed: 6322 }) + outline(lens(CX - 7), { w: 1.1, seed: 6323 }) + outline(lens(CX + 7), { w: 1.1, seed: 6324 }) + outline(tash, { w: 1.2, seed: 6325 }) + vee + [0, 1].map((i) => shape(ellipse(CX, b.top + 24 + i * 7, 1.5, 1.5, 8))).join('') + b.eyes,
		dark: '',
		tone: b.tone + hatch(box(CX - 18, b.top + 8, CX - 8, BACK), 1.3, 2.6, 6326, { cluster: 3, skip: 0.2 }),
		calm: '',
		huh: { wash: b.huh.wash, ink: b.huh.ink },
	};
}

/** A woman with a dark bob and fringe, hoop earrings and a striped top. */
function ana() {
	const look = LOOKS.ana;
	const b = body(look);
	const bob: P[] = curve([[CX - 20, b.cy + 14], [CX - 22, b.cy - 6], [CX - 14, b.cy - 22], [CX, b.cy - 25], [CX + 14, b.cy - 22], [CX + 22, b.cy - 6], [CX + 20, b.cy + 14], [CX + 15, b.cy + 14], [CX + 14, b.cy - 10], [CX - 4, b.cy - 12], [CX - 14, b.cy - 8], [CX - 15, b.cy + 14], [CX - 20, b.cy + 14]], 4);
	const stripes = [0, 1, 2].map((k) => stroke([[CX - look.shoulders + 4, b.top + 10 + k * 10], [CX + look.shoulders - 4, b.top + 10.5 + k * 10]], { w: 2.4, seed: 6420 + k, over: 0.2 })).join('');
	return {
		fill: b.fill,
		ink: b.ink + stripes + outline(ellipse(CX - 17, b.cy + 8, 2.5, 3, 10), { w: 0.9, seed: 6423 }) + outline(ellipse(CX + 17, b.cy + 8, 2.5, 3, 10), { w: 0.9, seed: 6424 }) + b.eyes,
		dark: shape(bob),
		tone: b.tone,
		calm: b.calm,
		huh: b.huh,
	};
}

/** A broad man with curly hair, a full beard and a checked shirt. */
function ben() {
	const look = LOOKS.ben;
	const b = body(look);
	const curls: P[] = Array.from({ length: 41 }, (_, i) => {
		const a = Math.PI * (1.05 + (i / 40) * 0.9);
		const r = 1 + 0.12 * Math.abs(Math.sin(i * 0.9));
		return [CX + Math.cos(a) * 20 * r, b.cy - 4 + Math.sin(a) * 24 * r];
	});
	const beard: P[] = curve([[CX - 18, b.cy + 2], [CX - 17, b.cy + 16], [CX - 8, b.cy + 26], [CX, b.cy + 28], [CX + 8, b.cy + 26], [CX + 17, b.cy + 16], [CX + 18, b.cy + 2], [CX + 10, b.cy + 6], [CX + 6, b.cy + 13], [CX - 6, b.cy + 13], [CX - 10, b.cy + 6], [CX - 18, b.cy + 2]], 3);
	const shirt: P[] = [[CX - look.shoulders + 4, b.top + 6], [CX + look.shoulders - 4, b.top + 6], [CX + look.shoulders - 2, BACK], [CX - look.shoulders + 2, BACK]];
	return {
		fill: b.fill + shape([...curls, [CX + 14, b.cy - 10], [CX - 14, b.cy - 10]]),
		ink: b.ink + line(curls, { w: 1.3, heavy: 0.6, seed: 6520 }) + b.eyes + stroke(curve([[CX - 5, b.cy + 9], [CX, b.cy + 10], [CX + 5, b.cy + 9]], 3), { w: 1, seed: 6521, over: 0.2 }),
		dark: shape(beard),
		tone: b.tone + hatch(shirt, 0, 6, 6522, { cluster: 2, skip: 0.1, trim: 0.05 }) + hatch(shirt, 1.57, 6, 6523, { cluster: 2, skip: 0.1, trim: 0.05 }) + hatch(box(CX - 18, b.cy - 28, CX + 18, b.cy - 12), 0.7, 1.8, 6524, { cluster: 3, skip: 0.1 }),
		calm: '',
		huh: b.huh,
	};
}

/** A little girl on a booster seat: pigtails with bows, freckles and a bib. */
function dot() {
	const look = LOOKS.dot;
	const b = body(look);
	const tail = (side: number): P[] => curve([[CX + side * 13, b.cy - 10], [CX + side * 24, b.cy - 14], [CX + side * 30, b.cy - 4], [CX + side * 27, b.cy + 6], [CX + side * 20, b.cy - 2], [CX + side * 14, b.cy - 4]], 4);
	const bow = (side: number): P[] => [[CX + side * 18, b.cy - 14], [CX + side * 24, b.cy - 20], [CX + side * 24, b.cy - 8], [CX + side * 18, b.cy - 14], [CX + side * 12, b.cy - 20], [CX + side * 12, b.cy - 8]];
	const fringe: P[] = curve([[CX - 15, b.cy - 4], [CX - 12, b.cy - 15], [CX, b.cy - 18], [CX + 12, b.cy - 15], [CX + 15, b.cy - 4], [CX + 6, b.cy - 9], [CX - 6, b.cy - 9], [CX - 15, b.cy - 4]], 4);
	const bib: P[] = curve([[CX - 14, b.neck + 4], [CX - 15, b.neck + 18], [CX, b.neck + 26], [CX + 15, b.neck + 18], [CX + 14, b.neck + 4]], 4);
	const freckles = [-1, 1].flatMap((side) => [0, 1, 2].map((i) => shape(ellipse(CX + side * (7 + i * 2), b.cy + 4 + (i % 2) * 2, 0.7, 0.7, 6)))).join('');
	return {
		fill: b.fill + shape(bib),
		ink: b.ink + line(loop(bib), { w: 1, seed: 6620 }) + b.eyes + freckles + outline(bow(-1), { w: 1, seed: 6621 }) + outline(bow(1), { w: 1, seed: 6622 }),
		dark: shape(tail(-1)) + shape(tail(1)) + shape(fringe),
		tone: b.tone,
		calm: b.calm,
		huh: b.huh,
	};
}

const BUILD: Record<DinerId, () => ReturnType<typeof ana>> = { gus, ana, ben, dot };

/** A bowl seen from the front and a little above, its rim at `y`. */
function bowl(y: number, seed: number) {
	const rim = ellipse(CX, y, 30, 8, 28);
	const body: P[] = [[CX - 30, y], ...curve([[CX - 30, y], [CX - 24, y + 16], [CX, y + 22], [CX + 24, y + 16], [CX + 30, y]], 6)];
	return { rim, body, ink: outline(rim, { w: 1.3, heavy: 0.8, seed }) + line(body, { w: 1.5, heavy: 1, seed: seed + 1 }), tone: hatch(body, 1.2, 2.6, seed + 2, { cluster: 3, skip: 0.2 }) };
}

function dishArt(dish: Dish) {
	if (dish === 'soup') {
		const b = bowl(158, 6700);
		const steam = [-12, 0, 12].map((dx, i) => stroke(curve([[CX + dx, 150], [CX + dx - 4, 142], [CX + dx + 3, 134], [CX + dx - 2, 126]], 4), { w: 1, seed: 6710 + i, over: 0.2 })).join('');
		const spoon = stroke([[CX + 14, 156], [CX + 34, 136]], { w: 1.8, seed: 6714, over: 0.3 });
		return { paper: shape(b.body) + shape(b.rim), food: shape(ellipse(CX, 159, 26, 5.5, 24)), ink: b.ink + steam + spoon, tone: b.tone };
	}
	if (dish === 'salad') {
		const b = bowl(160, 6720);
		const leaves = [-18, -6, 6, 18, -12, 12].map((dx, i) => ellipse(CX + dx, 152 - (i > 3 ? 6 : 0), 9, 5, 12));
		return { paper: shape(b.body) + shape(b.rim), food: leaves.map((l) => shape(l)).join(''), ink: b.ink + leaves.map((l, i) => outline(l, { w: 0.9, seed: 6730 + i }) + stroke([[l[6]?.[0] ?? CX, l[6]?.[1] ?? 150], [l[0]?.[0] ?? CX, l[0]?.[1] ?? 150]], { w: 0.6, seed: 6740 + i, over: 0.1 })).join('') + outline(ellipse(CX + 2, 146, 4, 4, 10), { w: 1, seed: 6746 }), tone: b.tone };
	}
	if (dish === 'burger') {
		const plate = ellipse(CX, 176, 36, 8, 28);
		const bun: P[] = [[CX - 22, 156], ...curve([[CX - 22, 156], [CX - 16, 140], [CX, 136], [CX + 16, 140], [CX + 22, 156]], 6)];
		const patty = box(CX - 23, 158, CX + 23, 165, 3);
		const base = box(CX - 21, 166, CX + 21, 173, 3);
		const lettuce = curve([[CX - 25, 157], [CX - 18, 160], [CX - 10, 156], [CX - 2, 160], [CX + 6, 156], [CX + 14, 160], [CX + 25, 157]], 3);
		const seeds = [[-8, 145], [0, 141], [9, 146], [-2, 149]].map(([dx, y], i) => stroke([[CX + (dx ?? 0), y ?? 145], [CX + (dx ?? 0) + 2, (y ?? 145) - 0.6]], { w: 1, seed: 6760 + i, over: 0.1 })).join('');
		return {
			paper: shape(plate),
			food: shape(bun) + shape(base),
			ink: outline(plate, { w: 1.3, heavy: 0.8, seed: 6750 }) + outline(bun, { w: 1.4, heavy: 1, seed: 6751 }) + outline(base, { w: 1.2, seed: 6752 }) + line(lettuce, { w: 1.2, seed: 6753 }) + shape(patty) + seeds,
			tone: hatch(bun, 0.4, 2.8, 6754, { cluster: 3, skip: 0.3 }),
		};
	}
	const x = CX + 38;
	const foot = ellipse(x, 182, 13, 3.5, 20);
	const cup: P[] = [[x - 20, 122], [x + 20, 122], [x + 9, 160], [x + 3, 164], [x + 3, 180], [x - 3, 180], [x - 3, 164], [x - 9, 160]];
	const scoops = [[0, 112, 17], [-6, 94, 14], [6, 80, 12]].map(([dx, y, r]) => ellipse(x + (dx ?? 0), y ?? 100, r ?? 12, (r ?? 12) * 0.9, 18));
	const cream: P[] = curve([[x - 10, 72], [x - 4, 62], [x + 2, 66], [x + 6, 56], [x + 10, 70]], 4);
	const cherry = ellipse(x + 3, 52, 5, 5, 14);
	const wafer = box(x + 10, 58, x + 16, 92);
	return {
		paper: shape(cup) + scoops.map((s) => shape(s)).join('') + shape(cream) + shape(wafer) + shape(foot),
		food: shape(scoops[1] ?? []),
		ink: outline(cup, { w: 1.3, heavy: 0.9, seed: 6770 }) + scoops.map((s, i) => outline(s, { w: 1.2, heavy: 0.8, seed: 6771 + i })).join('') + outline(cream, { w: 1.1, seed: 6775 }) + outline(wafer, { w: 1, seed: 6776 }) + outline(foot, { w: 1.1, seed: 6777 }) + shape(cherry) + stroke([[x + 4, 47], [x + 8, 38]], { w: 1, seed: 6778, over: 0.2 }),
		tone: hatch(cup, 1.3, 2.4, 6779, { cluster: 3, skip: 0.2 }) + hatch(wafer, 0.3, 2, 6780, { cluster: 3 }),
	};
}

/** The waiter's notepad: a sheet with a spiral along the top and a rule down the middle, half as tall as it is wide. */
function padArt() {
	const sheet: P[] = [[6, 14], [474, 12], [476, 196], [8, 198]];
	const rings = Array.from({ length: 14 }, (_, i) => stroke(ellipse(28 + i * 32.5, 12, 5, 9, 10), { w: 1.1, seed: 6820 + i, over: 0.2 })).join('');
	return {
		box: [0, 0, at(480), at(200)].join(' '),
		paper: shape(sheet),
		ink: outline(sheet, { w: 1.8, heavy: 1.3, seed: 6810, centre: [240, 100] }) + rings + stroke([[240, 36], [241, 188]], { w: 0.9, seed: 6815, over: 0.4 }),
	};
}

/** The whole figure, frozen into soup.art.ts. */
export function drawing() {
	return {
		width: at(W),
		box: [0, at(CROP), at(SEAT), at(H - CROP)].join(' '),
		view: [0, at(CROP), at(W), at(H - CROP)].join(' '),
		table: tableArt(),
		pad: padArt(),
		diners: DINERS.map(({ id, name, label }) => ({ id, name, label, ...BUILD[id]() })),
		dishes: Object.fromEntries(DISHES.map((dish) => [dish, dishArt(dish)])) as Record<Dish, ReturnType<typeof dishArt>>,
	};
}
