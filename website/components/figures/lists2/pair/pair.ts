// Two copies of one police lineup wall with height lines and painted spots 1 to 5, five made-up suspects drawn front-on to stand in front of it, and the witness's arrow sticker.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke } from './pen.ts';
import type { P } from './pen.ts';
import { SUSPECTS, type SuspectId } from './model.ts';

export const W = 560;
export const H = 340;
export const SPOT = W / SUSPECTS.length;
export const FLOOR = 300;
/** Each suspect is drawn in a box one spot wide that starts this far down the wall. */
export const TOP = 40;
const CX = SPOT / 2;

function wallArt() {
	const marks = Array.from({ length: 11 }, (_, i) => FLOOR - 20 - i * 20);
	const ruled = (odd: number) => marks.filter((_, i) => i % 2 === odd).map((y, i) => shape([[6, y], [W / 2, y + ((i % 3) - 1) * 0.5], [W - 6, y + 0.3]], false)).join('');
	const ticks = marks.flatMap((y, i) => (i % 2 ? [] : [stroke([[2, y], [14, y]], { w: 1.4, seed: 3120 + i, over: 0.2 })])).join('');
	const band = box(0, 0, W, 56);
	const floor: P[] = [[0, FLOOR], [W, FLOOR], [W, H], [0, H]];
	const tape = Array.from({ length: SUSPECTS.length }, (_, k) => {
		const x = SPOT * k + CX;
		return stroke([[x - 26, FLOOR + 14], [x + 26, FLOOR + 13]], { w: 2.4, seed: 3160 + k, over: 0.4 });
	}).join('');
	const guides = Array.from({ length: SUSPECTS.length - 1 }, (_, k) => shape([[SPOT * (k + 1), 60], [SPOT * (k + 1), FLOOR]], false)).join('');
	return {
		paper: shape(box(0, 0, W, FLOOR)),
		band: hatch(band, -0.9, 6, 3102, { cluster: 4, skip: 0.55, trim: 0.5 }),
		ruled: ruled(0),
		ruledThin: ruled(1),
		ink: ticks + line([[0, 56], [W, 57]], { w: 1.6, heavy: 0.8, seed: 3103, over: 1 }) + line([[0, FLOOR], [W, FLOOR + 1]], { w: 1.8, heavy: 1, seed: 3104, over: 1 }),
		floor: hatch(floor, 2.7, 5, 3105, { cluster: 4, skip: 0.4, trim: 0.45 }),
		tape,
		guides,
		numbers: Array.from({ length: SUSPECTS.length }, (_, k) => at(SPOT * k + CX)),
		numberY: at(44),
	};
}

type Look = {
	head: number;
	rx: number;
	ry: number;
	shoulders: number;
	hips: number;
	hem: number;
	seed: number;
};

const LOOKS: Record<SuspectId, Look> = {
	hat: { head: 96, rx: 12, ry: 16, shoulders: 22, hips: 196, hem: 252, seed: 3300 },
	moustache: { head: 150, rx: 15, ry: 15, shoulders: 27, hips: 238, hem: 238, seed: 3400 },
	stripes: { head: 122, rx: 13, ry: 15, shoulders: 24, hips: 214, hem: 214, seed: 3500 },
	curls: { head: 108, rx: 13, ry: 16, shoulders: 23, hips: 206, hem: 206, seed: 3600 },
	bowler: { head: 140, rx: 13, ry: 15, shoulders: 22, hips: 226, hem: 226, seed: 3700 },
};

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];

/** A body front-on: head, neck, a torso to the hem, arms hanging, two legs and shoes on the floor. */
function body(look: Look) {
	const { head, rx, ry, shoulders: s, hips, hem, seed } = look;
	const cy = head + ry;
	const neck = head + ry * 2 + 4;
	const mid = (neck + hem) / 2;
	const torso: P[] = curve([[CX - s + 7, neck - 1], [CX - s, neck + 8], [CX - s + 1, mid], [CX - s + 3, hem], [CX - s + 6, hem + 0.5], [CX, hem + 1], [CX + s - 6, hem + 0.5], [CX + s - 3, hem], [CX + s - 1, mid], [CX + s, neck + 8], [CX + s - 7, neck - 1], [CX - s + 7, neck - 1]], 4);
	const arm = (side: number): P[] => curve([[CX + side * (s - 3), neck + 5], [CX + side * (s + 4), neck + 14], [CX + side * (s + 6), hips - 8], [CX + side * (s + 1), hips - 6], [CX + side * (s - 2), neck + 22], [CX + side * (s - 3), neck + 5]], 3);
	const hand = (side: number): P[] => ellipse(CX + side * (s + 3.5), hips - 3, 4, 5, 12);
	const leg = (side: number): P[] => [[CX + side * 2, hem - 2], [CX + side * 13, hem - 2], [CX + side * 12, FLOOR - 6], [CX + side * 3, FLOOR - 6]];
	const shoe = (side: number): P[] => ellipse(CX + side * 9, FLOOR - 4, 9, 4, 14);
	const face = ellipse(CX, cy, rx, ry, 28);
	const fill = shape(torso) + shape(arm(-1)) + shape(arm(1)) + shape(leg(-1)) + shape(leg(1)) + shape(face) + shape(hand(-1)) + shape(hand(1)) + shape(box(CX - 4, neck - 6, CX + 4, neck + 2));
	const ink =
		outline(torso, { w: 1.4, heavy: 1, seed: seed + 1, centre: [CX, (neck + hem) / 2] }) +
		line(loop(arm(-1)), { w: 1.2, heavy: 0.8, seed: seed + 2 }) +
		line(loop(arm(1)), { w: 1.2, heavy: 0.8, seed: seed + 3 }) +
		line(loop(leg(-1)), { w: 1.2, heavy: 0.8, seed: seed + 4 }) +
		line(loop(leg(1)), { w: 1.2, heavy: 0.8, seed: seed + 5 }) +
		outline(face, { w: 1.3, heavy: 0.9, seed: seed + 6 }) +
		line(loop(hand(-1)), { w: 1, seed: seed + 12 }) +
		line(loop(hand(1)), { w: 1, seed: seed + 13 }) +
		stroke([[CX - 4, neck - 5], [CX - 4, neck]], { w: 1, seed: seed + 7, over: 0.2 }) +
		stroke([[CX + 4, neck - 5], [CX + 4, neck]], { w: 1, seed: seed + 8, over: 0.2 });
	const shoes = shape(shoe(-1)) + shape(shoe(1));
	const tone =
		hatch([[CX + s - 8, neck + 4], [CX + s, neck + 6], [CX + s - 3, hem], [CX + s - 12, hem]], 1.1, 2.6, seed + 9, { cluster: 3, skip: 0.2, trim: 0.3 }) +
		hatch(leg(1), 1.2, 2.4, seed + 10, { cluster: 3, skip: 0.15 });
	const shadow = hatch(ellipse(CX + 4, FLOOR + 2, 30, 5, 20), 0.15, 2.2, seed + 11, { cluster: 4, skip: 0.2 });
	return { cy, neck, fill, ink, shoes, tone, shadow, coat: shape(torso) };
}

const eyes = (cy: number, gap: number, seed: number) => [CX - gap, CX + gap].map((x, i) => shape(ellipse(x, cy - 2, 1.6, 2, 8)) + stroke([[x - 4, cy - 7 + i], [x + 3, cy - 7 - i]], { w: 0.9, seed: seed + i, over: 0.2 })).join('');
const mouth = (y: number, seed: number) => stroke(curve([[CX - 5, y], [CX, y + 0.6], [CX + 5, y - 0.4]], 3), { w: 0.9, seed, over: 0.2 });

/** The tall one: a fedora, a long belted trench coat with its collar up. */
function hatMan() {
	const look = LOOKS.hat;
	const b = body(look);
	const crown: P[] = [[CX - 12, look.head + 4], [CX - 10, look.head - 14], [CX, look.head - 10], [CX + 10, look.head - 14], [CX + 12, look.head + 4]];
	const brim = ellipse(CX, look.head + 4, 23, 4.5, 22);
	const belt = box(CX - look.shoulders + 2, look.hips - 4, CX + look.shoulders - 2, look.hips + 2);
	const coat = b.ink + outline(crown, { w: 1.3, heavy: 1, seed: 3320 }) + outline(brim, { w: 1.3, heavy: 1, seed: 3321 }) + outline(belt, { w: 1, seed: 3322 }) + stroke([[CX - 9, b.neck - 2], [CX, b.neck + 22], [CX + 9, b.neck - 2]], { w: 1.1, seed: 3323, over: 0.3 }) + stroke([[CX, b.neck + 22], [CX, look.hem - 2]], { w: 0.8, seed: 3324, over: 0.3 });
	return {
		fill: b.fill,
		kraft: b.coat,
		ink: coat + eyes(b.cy, 5, 3330) + mouth(b.cy + 8, 3332),
		dark: shape(crown) + shape(brim) + b.shoes,
		tone: b.tone + hatch(box(CX - 12, look.head - 4, CX + 12, look.head + 2), 0.2, 1.6, 3325, { cluster: 3 }),
		shadow: b.shadow,
		chest: [CX + 9, b.neck + 34] as P,
	};
}

/** The short round one, bald, with a huge handlebar moustache and braces. */
function moustacheMan() {
	const look = LOOKS.moustache;
	const b = body(look);
	const tash: P[] = curve([[CX - 15, b.cy + 2], [CX - 10, b.cy + 8], [CX - 3, b.cy + 4], [CX, b.cy + 6], [CX + 3, b.cy + 4], [CX + 10, b.cy + 8], [CX + 15, b.cy + 2], [CX + 9, b.cy + 11], [CX, b.cy + 8], [CX - 9, b.cy + 11], [CX - 15, b.cy + 2]], 3);
	const braces = [-1, 1].map((side, i) => stroke([[CX + side * 13, b.neck + 2], [CX + side * 11, look.hem - 2]], { w: 1.6, seed: 3420 + i, over: 0.3 })).join('');
	const shine = stroke(curve([[CX - 8, look.head + 6], [CX - 3, look.head + 3], [CX + 2, look.head + 4]], 3), { w: 0.8, seed: 3424, over: 0.2 });
	return {
		fill: b.fill,
		kraft: '',
		ink: b.ink + braces + shine + eyes(b.cy - 2, 6, 3430) + outline(ellipse(CX - 16, b.cy, 2.5, 4, 10), { w: 0.9, seed: 3426 }) + outline(ellipse(CX + 16, b.cy, 2.5, 4, 10), { w: 0.9, seed: 3427 }),
		dark: shape(tash) + b.shoes,
		tone: b.tone,
		shadow: b.shadow,
		chest: [CX + 3, b.neck + 22] as P,
	};
}

/** The middle one: a rolled beanie, a striped jumper and stubble. */
function stripesMan() {
	const look = LOOKS.stripes;
	const b = body(look);
	const beanie: P[] = [[CX - 14, look.head + 8], ...curve([[CX - 14, look.head + 6], [CX - 10, look.head - 6], [CX, look.head - 10], [CX + 10, look.head - 6], [CX + 14, look.head + 6]], 5), [CX + 14, look.head + 8]];
	const fold = box(CX - 15, look.head + 2, CX + 15, look.head + 9, 2);
	const stripes = [0, 1, 2, 3, 4].filter((k) => b.neck + 12 + k * 14 < look.hem - 6).map((k) => {
		const y = b.neck + 12 + k * 14;
		return stroke([[CX - look.shoulders + 2, y], [CX + look.shoulders - 2, y + 0.6]], { w: 3, seed: 3520 + k, over: 0.2 });
	}).join('');
	const stubble = hatch([[CX - 9, b.cy + 5], [CX + 9, b.cy + 5], [CX + 6, b.cy + 13], [CX - 6, b.cy + 13]], 1.57, 1.8, 3530, { cluster: 3, skip: 0.35, trim: 0.6 });
	return {
		fill: b.fill,
		kraft: '',
		ink: b.ink + stripes + outline(beanie, { w: 1.3, heavy: 1, seed: 3521 }) + outline(fold, { w: 1.2, seed: 3522 }) + eyes(b.cy, 5, 3532) + mouth(b.cy + 7, 3534),
		dark: b.shoes,
		tone: b.tone + stubble + hatch(beanie, 0.9, 2, 3523, { cluster: 3, skip: 0.1 }),
		shadow: b.shadow,
		chest: [CX + 8, b.neck + 26] as P,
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
	const bumps = line(mop, { w: 1.2, heavy: 0.6, seed: 3620 });
	const lens = (x: number): P[] => box(x - 6, b.cy - 6, x + 6, b.cy + 1, 2.5);
	const collar = stroke([[CX - 10, b.neck], [CX - 3, b.neck + 10], [CX, b.neck + 4], [CX + 3, b.neck + 10], [CX + 10, b.neck]], { w: 1.1, seed: 3640, over: 0.3 });
	const buttons = [18, 34, 50].map((d) => shape(ellipse(CX, b.neck + d, 1.4, 1.4, 8))).join('');
	return {
		fill: b.fill + shape([...mop, [CX + 12, b.cy - 6], [CX - 12, b.cy - 6]]),
		kraft: '',
		ink: b.ink + bumps + collar + buttons + stroke([[CX - 1, b.cy - 4], [CX + 1, b.cy - 4]], { w: 1, seed: 3641, over: 0.4 }) + mouth(b.cy + 8, 3642),
		dark: shape(lens(CX - 7)) + shape(lens(CX + 7)) + b.shoes,
		tone: b.tone + hatch(box(CX - 18, b.cy - 23, CX + 18, b.cy - 11), 0.7, 1.7, 3643, { cluster: 3, skip: 0.1 }) + hatch(box(CX - 19, b.cy - 11, CX - 12, b.cy + 14), 1.3, 1.7, 3644, { cluster: 3, skip: 0.1 }) + hatch(box(CX + 12, b.cy - 11, CX + 19, b.cy + 14), 1.3, 1.7, 3645, { cluster: 3, skip: 0.1 }),
		shadow: b.shadow,
		chest: [CX + 9, b.neck + 28] as P,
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
		fill: b.fill,
		kraft: shape(vest),
		ink: b.ink + outline(vest, { w: 1.1, seed: 3720 }) + [40, 50, 60].map((d, i) => outline(ellipse(CX, b.neck + d, 1.5, 1.5, 8), { w: 0.8, seed: 3730 + i })).join('') + eyes(b.cy, 5, 3734) + mouth(b.cy + 9, 3736),
		dark: shape(dome) + shape(brim) + shape(tie) + stroke([[CX - 7, b.cy + 5], [CX - 1, b.cy + 4], [CX + 1, b.cy + 4], [CX + 7, b.cy + 5]], { w: 1.4, seed: 3738, over: 0.2 }) + b.shoes,
		tone: b.tone,
		shadow: b.shadow,
		chest: [CX - 8, b.neck + 20] as P,
	};
}

const BUILD: Record<SuspectId, () => ReturnType<typeof hatMan>> = {
	hat: hatMan,
	moustache: moustacheMan,
	stripes: stripesMan,
	curls: curlsMan,
	bowler: bowlerMan,
};

/** The witness's sticker: a pink disc with an arrow pointing up at the face above it, drawn about its own centre. */
function stickerArt() {
	const disc = ellipse(0, 0, 19, 19, 30);
	const arrow: P[] = [[0, -14], [11, -1.5], [4.5, -1.5], [4.5, 12], [-4.5, 12], [-4.5, -1.5], [-11, -1.5]];
	return {
		disc: shape(disc),
		ink: outline(disc, { w: 1.3, heavy: 0.8, seed: 3801 }),
		arrow: shape(arrow),
	};
}

/** The whole figure, frozen into pair.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		box: [0, at(TOP), at(SPOT), at(H - TOP)].join(' '),
		wall: wallArt(),
		suspects: SUSPECTS.map(({ id, who }) => {
			const look = BUILD[id]();
			const [x, y] = look.chest;
			return { id, who, ...look, chest: 'transform: translate(' + at(x) + 'px, ' + at(y) + 'px) rotate(-8deg)' };
		}),
		sticker: stickerArt(),
	};
}
