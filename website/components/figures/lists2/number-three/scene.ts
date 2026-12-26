// One police lineup wall with spots 1 to 5 painted along the top, five made-up men each holding his own name card, and the two arrows that run up from the witness's slips to a spot on the floor.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';
import { SUSPECTS, type SuspectId } from './model.ts';

export const W = 560;
export const FLOOR = 300;
export const H = 340;
/** The band under the floor the two arrows climb through, from the slips' tops up to the floor. */
export const BAND = 78;
export const SPOT = W / SUSPECTS.length;
/** Each man is drawn in a box one spot wide that starts this far down the wall. */
export const TOP = 40;
const CX = SPOT / 2;
const ALL = H + BAND;

function wallArt() {
	const marks = Array.from({ length: 11 }, (_, i) => FLOOR - 20 - i * 20);
	const ruled = (odd: number) => marks.filter((_, i) => i % 2 === odd).map((y, i) => shape([[6, y], [W / 2, y + ((i % 3) - 1) * 0.5], [W - 6, y + 0.3]], false)).join('');
	const ticks = marks.flatMap((y, i) => (i % 2 ? [] : [stroke([[2, y], [14, y]], { w: 1.4, seed: 4120 + i, over: 0.2 })])).join('');
	const floor: P[] = [[0, FLOOR], [W, FLOOR], [W, H], [0, H]];
	const tape = Array.from({ length: SUSPECTS.length }, (_, k) => {
		const x = SPOT * k + CX;
		return stroke([[x - 26, FLOOR + 14], [x + 26, FLOOR + 13]], { w: 2.4, seed: 4160 + k, over: 0.4 });
	}).join('');
	const guides = Array.from({ length: SUSPECTS.length - 1 }, (_, k) => shape([[SPOT * (k + 1), 60], [SPOT * (k + 1), FLOOR]], false)).join('');
	return {
		paper: shape(box(0, 0, W, FLOOR)),
		band: hatch(box(0, 0, W, 56), -0.9, 6, 4102, { cluster: 4, skip: 0.55, trim: 0.5 }),
		ruled: ruled(0),
		ruledThin: ruled(1),
		ink: ticks + line([[0, 56], [W, 57]], { w: 1.6, heavy: 0.8, seed: 4103, over: 1 }) + line([[0, FLOOR], [W, FLOOR + 1]], { w: 1.8, heavy: 1, seed: 4104, over: 1 }),
		floor: hatch(floor, 2.7, 5, 4105, { cluster: 4, skip: 0.4, trim: 0.45 }),
		tape,
		guides,
		numbers: Array.from({ length: SUSPECTS.length }, (_, k) => at(SPOT * k + CX)),
		numberY: at(44),
	};
}

type Look = { head: number; rx: number; ry: number; shoulders: number; hips: number; hem: number; seed: number };

const LOOKS: Record<SuspectId, Look> = {
	hat: { head: 96, rx: 12, ry: 16, shoulders: 22, hips: 196, hem: 252, seed: 4300 },
	stripes: { head: 122, rx: 13, ry: 15, shoulders: 24, hips: 214, hem: 214, seed: 4500 },
	moustache: { head: 150, rx: 15, ry: 15, shoulders: 27, hips: 238, hem: 238, seed: 4400 },
	curls: { head: 108, rx: 13, ry: 16, shoulders: 23, hips: 206, hem: 206, seed: 4600 },
	bowler: { head: 140, rx: 13, ry: 15, shoulders: 22, hips: 226, hem: 226, seed: 4700 },
};

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];
const CARD = 34;

/** A body front-on holding a name card across his chest: head, neck, torso to the hem, bent arms, two legs and shoes on the floor. */
function body(look: Look) {
	const { head, rx, ry, shoulders: s, hem, seed } = look;
	const cy = head + ry;
	const neck = head + ry * 2 + 4;
	const mid = (neck + hem) / 2;
	const cardTop = neck + 12;
	const cardBottom = cardTop + 26;
	const torso: P[] = curve([[CX - s + 7, neck - 1], [CX - s, neck + 8], [CX - s + 1, mid], [CX - s + 3, hem], [CX - s + 6, hem + 0.5], [CX, hem + 1], [CX + s - 6, hem + 0.5], [CX + s - 3, hem], [CX + s - 1, mid], [CX + s, neck + 8], [CX + s - 7, neck - 1], [CX - s + 7, neck - 1]], 4);
	const arm = (side: number): P[] => curve([[CX + side * (s - 3), neck + 5], [CX + side * (s + 5), neck + 16], [CX + side * (s + 7), cardBottom + 8], [CX + side * (CARD - 2), cardBottom + 3], [CX + side * (CARD - 6), cardBottom - 5], [CX + side * (s + 1), cardBottom], [CX + side * (s - 2), neck + 20], [CX + side * (s - 3), neck + 5]], 3);
	const hand = (side: number): P[] => ellipse(CX + side * (CARD - 4), cardBottom - 1, 5, 5.5, 12);
	const leg = (side: number): P[] => [[CX + side * 2, hem - 2], [CX + side * 13, hem - 2], [CX + side * 12, FLOOR - 6], [CX + side * 3, FLOOR - 6]];
	const shoe = (side: number): P[] => ellipse(CX + side * 9, FLOOR - 4, 9, 4, 14);
	const face = ellipse(CX, cy, rx, ry, 28);
	const card = box(CX - CARD, cardTop, CX + CARD, cardBottom, 2);
	const fill = shape(torso) + shape(arm(-1)) + shape(arm(1)) + shape(leg(-1)) + shape(leg(1)) + shape(face) + shape(box(CX - 4, neck - 6, CX + 4, neck + 2));
	const ink =
		outline(torso, { w: 1.4, heavy: 1, seed: seed + 1, centre: [CX, mid] }) +
		line(loop(arm(-1)), { w: 1.2, heavy: 0.8, seed: seed + 2 }) +
		line(loop(arm(1)), { w: 1.2, heavy: 0.8, seed: seed + 3 }) +
		line(loop(leg(-1)), { w: 1.2, heavy: 0.8, seed: seed + 4 }) +
		line(loop(leg(1)), { w: 1.2, heavy: 0.8, seed: seed + 5 }) +
		outline(face, { w: 1.3, heavy: 0.9, seed: seed + 6 }) +
		stroke([[CX - 4, neck - 5], [CX - 4, neck]], { w: 1, seed: seed + 7, over: 0.2 }) +
		stroke([[CX + 4, neck - 5], [CX + 4, neck]], { w: 1, seed: seed + 8, over: 0.2 });
	const tone =
		hatch([[CX + s - 8, neck + 4], [CX + s, neck + 6], [CX + s - 3, hem], [CX + s - 12, hem]], 1.1, 2.6, seed + 9, { cluster: 3, skip: 0.2, trim: 0.3 }) +
		hatch(leg(1), 1.2, 2.4, seed + 10, { cluster: 3, skip: 0.15 });
	const held = {
		paper: shape(card),
		ink: outline(card, { w: 1.3, heavy: 1, seed: seed + 14, centre: [CX, cardTop + 13] }) + line(loop(hand(-1)), { w: 1, seed: seed + 15 }) + line(loop(hand(1)), { w: 1, seed: seed + 16 }),
		hands: shape(hand(-1)) + shape(hand(1)),
		nameX: at(CX),
		nameY: at(cardTop + 19),
	};
	const shock = [-1, 1]
		.flatMap((side) =>
			[-0.55, 0, 0.55].map((tilt, i) => {
				const a = tilt + (side < 0 ? Math.PI : 0);
				const r0 = rx + 5;
				const r1 = rx + 17 - Math.abs(tilt) * 5;
				return stroke([[CX + Math.cos(a) * r0, cy - 4 + Math.sin(a) * r0 * side], [CX + Math.cos(a) * r1, cy - 4 + Math.sin(a) * r1 * side]], { w: 2.2, seed: seed + 20 + i + (side + 1) * 3, over: 0.2 });
			}),
		)
		.join('');
	const drop: P[] = curve([[CX + rx + 3, cy - ry - 2], [CX + rx + 8, cy - ry + 9], [CX + rx + 3, cy - ry + 14], [CX + rx - 2, cy - ry + 9], [CX + rx + 3, cy - ry - 2]], 4);
	const gasp = ellipse(CX, cy + 9, 3.2, 4, 12);
	const alarm = {
		wash: wash(ellipse(CX + 2, cy - 1, rx + 19, ry + 17, 16), seed + 32, 5, 12),
		ink: shock + outline(drop, { w: 1.1, seed: seed + 30 }) + outline(gasp, { w: 1.2, seed: seed + 31 }),
		drop: shape(drop),
		mouth: shape(gasp),
	};
	const shadow = hatch(ellipse(CX + 4, FLOOR + 2, 30, 5, 20), 0.15, 2.2, seed + 11, { cluster: 4, skip: 0.2 });
	return { cy, neck, fill, ink, shoes: shape(shoe(-1)) + shape(shoe(1)), tone, shadow, coat: shape(torso), held, alarm };
}

const eyes = (cy: number, gap: number, seed: number) => [CX - gap, CX + gap].map((x, i) => shape(ellipse(x, cy - 2, 1.6, 2, 8)) + stroke([[x - 4, cy - 7 + i], [x + 3, cy - 7 - i]], { w: 0.9, seed: seed + i, over: 0.2 })).join('');
const mouth = (y: number, seed: number) => stroke(curve([[CX - 5, y], [CX, y + 0.6], [CX + 5, y - 0.4]], 3), { w: 0.9, seed, over: 0.2 });

/** The tall one: a fedora and a long belted trench coat. */
function hatMan() {
	const look = LOOKS.hat;
	const b = body(look);
	const crown: P[] = [[CX - 12, look.head + 4], [CX - 10, look.head - 14], [CX, look.head - 10], [CX + 10, look.head - 14], [CX + 12, look.head + 4]];
	const brim = ellipse(CX, look.head + 4, 23, 4.5, 22);
	const belt = box(CX - look.shoulders + 2, look.hips - 4, CX + look.shoulders - 2, look.hips + 2);
	return {
		...b,
		kraft: b.coat,
		ink: b.ink + outline(crown, { w: 1.3, heavy: 1, seed: 4320 }) + outline(brim, { w: 1.3, heavy: 1, seed: 4321 }) + outline(belt, { w: 1, seed: 4322 }) + stroke([[CX, b.neck + 40], [CX, look.hem - 2]], { w: 0.8, seed: 4324, over: 0.3 }) + eyes(b.cy, 5, 4330),
		calm: mouth(b.cy + 8, 4332),
		dark: shape(crown) + shape(brim) + b.shoes,
		tone: b.tone + hatch(box(CX - 12, look.head - 4, CX + 12, look.head + 2), 0.2, 1.6, 4325, { cluster: 3 }),
	};
}

/** The short round one, bald, with a huge handlebar moustache and braces. */
function moustacheMan() {
	const look = LOOKS.moustache;
	const b = body(look);
	const tash: P[] = curve([[CX - 15, b.cy + 2], [CX - 10, b.cy + 8], [CX - 3, b.cy + 4], [CX, b.cy + 6], [CX + 3, b.cy + 4], [CX + 10, b.cy + 8], [CX + 15, b.cy + 2], [CX + 9, b.cy + 11], [CX, b.cy + 8], [CX - 9, b.cy + 11], [CX - 15, b.cy + 2]], 3);
	const braces = [-1, 1].map((side, i) => stroke([[CX + side * 13, b.neck + 2], [CX + side * 11, look.hem - 2]], { w: 1.6, seed: 4420 + i, over: 0.3 })).join('');
	const shine = stroke(curve([[CX - 8, look.head + 6], [CX - 3, look.head + 3], [CX + 2, look.head + 4]], 3), { w: 0.8, seed: 4424, over: 0.2 });
	return {
		...b,
		kraft: '',
		ink: b.ink + braces + shine + eyes(b.cy - 2, 6, 4430) + outline(ellipse(CX - 16, b.cy, 2.5, 4, 10), { w: 0.9, seed: 4426 }) + outline(ellipse(CX + 16, b.cy, 2.5, 4, 10), { w: 0.9, seed: 4427 }),
		calm: '',
		dark: shape(tash) + b.shoes,
	};
}

/** A rolled beanie, a striped jumper and stubble. */
function stripesMan() {
	const look = LOOKS.stripes;
	const b = body(look);
	const beanie: P[] = [[CX - 14, look.head + 8], ...curve([[CX - 14, look.head + 6], [CX - 10, look.head - 6], [CX, look.head - 10], [CX + 10, look.head - 6], [CX + 14, look.head + 6]], 5), [CX + 14, look.head + 8]];
	const fold = box(CX - 15, look.head + 2, CX + 15, look.head + 9, 2);
	const stripes = [0, 1, 2, 3, 4]
		.filter((k) => b.neck + 12 + k * 14 < look.hem - 6)
		.map((k) => {
			const y = b.neck + 12 + k * 14;
			return stroke([[CX - look.shoulders + 2, y], [CX + look.shoulders - 2, y + 0.6]], { w: 3, seed: 4520 + k, over: 0.2 });
		})
		.join('');
	const stubble = hatch([[CX - 9, b.cy + 5], [CX + 9, b.cy + 5], [CX + 6, b.cy + 13], [CX - 6, b.cy + 13]], 1.57, 1.8, 4530, { cluster: 3, skip: 0.35, trim: 0.6 });
	return {
		...b,
		kraft: '',
		ink: b.ink + stripes + outline(beanie, { w: 1.3, heavy: 1, seed: 4521 }) + outline(fold, { w: 1.2, seed: 4522 }) + eyes(b.cy, 5, 4532),
		calm: mouth(b.cy + 7, 4534),
		dark: b.shoes,
		tone: b.tone + stubble + hatch(beanie, 0.9, 2, 4523, { cluster: 3, skip: 0.1 }),
	};
}

/** A big mop of curls and dark glasses, collar open. */
function curlsMan() {
	const look = LOOKS.curls;
	const b = body(look);
	const mop: P[] = Array.from({ length: 61 }, (_, i) => {
		const a = Math.PI * (0.86 + (i / 60) * 1.28);
		const r = 1 + 0.16 * Math.abs(Math.sin(i * 0.62));
		return [CX + Math.cos(a) * 17 * r, b.cy - 2 + Math.sin(a) * 20 * r];
	});
	const lens = (x: number): P[] => box(x - 6, b.cy - 6, x + 6, b.cy + 1, 2.5);
	const collar = stroke([[CX - 10, b.neck], [CX - 3, b.neck + 10], [CX, b.neck + 4], [CX + 3, b.neck + 10], [CX + 10, b.neck]], { w: 1.1, seed: 4640, over: 0.3 });
	return {
		...b,
		fill: b.fill + shape([...mop, [CX + 12, b.cy - 6], [CX - 12, b.cy - 6]]),
		kraft: '',
		ink: b.ink + line(mop, { w: 1.2, heavy: 0.6, seed: 4620 }) + collar + stroke([[CX - 1, b.cy - 4], [CX + 1, b.cy - 4]], { w: 1, seed: 4641, over: 0.4 }),
		calm: mouth(b.cy + 8, 4642),
		dark: shape(lens(CX - 7)) + shape(lens(CX + 7)) + b.shoes,
		tone: b.tone + hatch(box(CX - 18, b.cy - 23, CX + 18, b.cy - 11), 0.7, 1.7, 4643, { cluster: 3, skip: 0.1 }) + hatch(box(CX - 19, b.cy - 11, CX - 12, b.cy + 14), 1.3, 1.7, 4644, { cluster: 3, skip: 0.1 }) + hatch(box(CX + 12, b.cy - 11, CX + 19, b.cy + 14), 1.3, 1.7, 4645, { cluster: 3, skip: 0.1 }),
	};
}

/** The neat one: a bowler hat, a pencil moustache, a bow tie and a waistcoat. */
function bowlerMan() {
	const look = LOOKS.bowler;
	const b = body(look);
	const dome: P[] = [[CX - 12, look.head + 4], ...curve([[CX - 12, look.head + 3], [CX - 9, look.head - 9], [CX, look.head - 13], [CX + 9, look.head - 9], [CX + 12, look.head + 3]], 5), [CX + 12, look.head + 4]];
	const brim = ellipse(CX, look.head + 4, 17, 3.5, 20);
	const tie: P[] = [[CX - 8, b.neck + 1], [CX, b.neck + 4], [CX + 8, b.neck + 1], [CX + 8, b.neck + 8], [CX, b.neck + 5], [CX - 8, b.neck + 8]];
	const vest: P[] = [[CX - 13, b.neck + 6], [CX, b.neck + 26], [CX + 13, b.neck + 6], [CX + 14, look.hem - 4], [CX, look.hem + 2], [CX - 14, look.hem - 4]];
	return {
		...b,
		kraft: shape(vest),
		ink: b.ink + outline(vest, { w: 1.1, seed: 4720 }) + eyes(b.cy, 5, 4734),
		calm: mouth(b.cy + 9, 4736),
		dark: shape(dome) + shape(brim) + shape(tie) + stroke([[CX - 7, b.cy + 5], [CX - 1, b.cy + 4], [CX + 1, b.cy + 4], [CX + 7, b.cy + 5]], { w: 1.4, seed: 4738, over: 0.2 }) + b.shoes,
	};
}

const BUILD: Record<SuspectId, () => ReturnType<typeof hatMan>> = {
	hat: hatMan,
	stripes: stripesMan,
	moustache: moustacheMan,
	curls: curlsMan,
	bowler: bowlerMan,
};

/** One loose arrow from the top of a slip at `fromX` up to the floor in front of spot `k`. */
function arrow(fromX: number, k: number, seed: number) {
	const toX = SPOT * k + CX + (fromX < W / 2 ? -9 : 9);
	const tip: P = [toX, FLOOR + 18];
	const start: P = [fromX, ALL - 2];
	const bend: P = [(fromX * 0.6 + toX * 0.4), H + BAND * 0.45];
	const shaft = curve([start, bend, [toX, H + 4], [tip[0], tip[1] + 12]], 6);
	const head: P[] = [[tip[0], tip[1]], [tip[0] + 8, tip[1] + 15], [tip[0] + 1.5, tip[1] + 12], [tip[0] - 1.5, tip[1] + 12], [tip[0] - 8, tip[1] + 15]];
	return stroke(shaft, { w: 2.4, seed, over: 0.3 }) + shape(head) + outline(head, { w: 1, seed: seed + 1 });
}

/** A torn slip of notepaper three times as wide as it is tall, with a pin at the top. */
function slipArt() {
	const edge: P[] = [[8, 10], [150, 6], [292, 11], [294, 52], [286, 92], [210, 95], [150, 90], [80, 96], [10, 92], [6, 50]];
	const pin: P[] = ellipse(150, 16, 6, 6, 14);
	return {
		box: [0, 0, at(300), at(100)].join(' '),
		paper: shape(edge),
		ink: outline(edge, { w: 1.6, heavy: 1.2, seed: 4980, centre: [150, 50] }) + shape(pin),
	};
}

/** The whole figure, frozen into number-three.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(ALL),
		rows: 'top:' + Math.round((TOP / ALL) * 10000) / 100 + '%;height:' + Math.round(((H - TOP) / ALL) * 10000) / 100 + '%',
		box: [0, at(TOP), at(SPOT), at(H - TOP)].join(' '),
		wall: wallArt(),
		suspects: SUSPECTS.map(({ id, name, label }) => {
			const look = BUILD[id]();
			return { id, name: name.toUpperCase(), label, fill: look.fill, kraft: look.kraft, tone: look.tone, dark: look.dark, ink: look.ink, calm: look.calm, shadow: look.shadow, held: look.held, alarm: look.alarm };
		}),
		slip: slipArt(),
		arrows: {
			number: SUSPECTS.map((_, k) => arrow(W * 0.25, k, 4900 + k * 4)),
			name: SUSPECTS.map((_, k) => arrow(W * 0.75, k, 4950 + k * 4)),
		},
	};
}
