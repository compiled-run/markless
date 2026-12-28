// A novelty-shop counter, front on: one wish packet standing in a worn cardboard display beside an empty slot, the stick behind its window, and the shop cat asleep on the counter.
import { seeded } from '../../ink/ink.ts';
import { at, compact, curve, ellipse, hatch, line, offset, outline, shape, stroke, wash } from '../wish-hands/pen.ts';
import { brokenHalf, brush, eye, face, halftone, heart, move, place, scrawl, sparkle, specks, star5, willow } from '../wish-hands/print.ts';
import type { P } from '../wish-hands/print.ts';

export const W = 1000;
export const H = 760;
const COUNTER = 612;
/** The part of the shop in view: the bare wall on the far left and the foot of the counter are cut off. */
const VIEW = { x0: 180, y1: 704 };
const EDGE = 640;
/** The display: header card, tray front panel, and the packet standing in the left slot. */
const CARD = { x0: 262, x1: 690, top: 26 };
const TRAY = { x0: 250, x1: 702, y0: 540, y1: 626, back: 492 };
const PACK = { x: 300, y: 134, w: 196, h: 420 };
const SLOT = { x0: 512, x1: 686 };
/** The die-cut window on the packet, in packet units. */
const WIN = { u0: 46, u1: 150, v0: 150, v1: 372 };
const STICK = { u: 98, v0: 166, v1: 356, r: 11 };

const toPack = place(PACK.x, PACK.y);

/** Wood grain or board lines as plain pen strokes: wavy runs broken into pieces. */
function runs(from: number, to: number, count: number, across: [number, number], seed: number, vertical = false): string {
	const rnd = seeded(seed);
	const out: string[] = [];
	for (let k = 0; k < count; k++) {
		const base = from + ((to - from) * (k + 0.5)) / count + (rnd() - 0.5) * 3;
		const phase = rnd() * 6;
		for (let s = across[0] - rnd() * 60; s < across[1]; ) {
			const len = 40 + rnd() * 160;
			if (rnd() > 0.3) {
				const a = Math.min(len, across[1] - s);
				const pts = [0, 0.5, 1].map((f): P => {
					const along = s + a * f;
					const off = base + Math.sin(along / 70 + phase) * 1.6;
					return vertical ? [off, along] : [along, off];
				});
				const c: P = [2 * pts[1]![0] - (pts[0]![0] + pts[2]![0]) / 2, 2 * pts[1]![1] - (pts[0]![1] + pts[2]![1]) / 2];
				out.push(`M${at(pts[0]![0])} ${at(pts[0]![1])}Q${at(c[0])} ${at(c[1])} ${at(pts[2]![0])} ${at(pts[2]![1])}`);
			}
			s += len + 6 + rnd() * 40;
		}
	}
	return compact(out.join(''));
}

function shopArt() {
	const wall: P[] = [[-10, -10], [W + 10, -10], [W + 10, COUNTER], [-10, COUNTER]];
	const top: P[] = [[-10, COUNTER], [W + 10, COUNTER], [W + 10, EDGE], [-10, EDGE]];
	const front: P[] = [[-10, EDGE], [W + 10, EDGE], [W + 10, H + 10], [-10, H + 10]];
	const boards = Array.from({ length: 13 }, (_, i) => -10 + i * 84);
	return {
		wall: shape(wall),
		boards: compact(boards.map((x, i) => `M${at(x + (i % 2))} ${at(-10)}Q${at(x - 1)} ${at(300)} ${at(x + 1)} ${at(COUNTER)}`).join('')),
		wallTone: hatch(wall, 1.52, 4.4, 8001, { cluster: 4, skip: 0.6, trim: 0.55 }) + hatch([[-10, COUNTER - 30], [W + 10, COUNTER - 30], [W + 10, COUNTER], [-10, COUNTER]], 0.02, 2.4, 8002, { cluster: 4, skip: 0.45, trim: 0.5 }),
		top: shape(top),
		topGrain: runs(COUNTER + 4, EDGE - 4, 4, [-10, W + 10], 8003),
		front: shape(front),
		frontGrain: runs(EDGE + 6, H, 7, [-10, W + 10], 8004),
		frontTone: hatch([[-10, EDGE], [W + 10, EDGE], [W + 10, EDGE + 26], [-10, EDGE + 26]], 0.03, 1.5, 8005, { cluster: 5, skip: 0.15, trim: 0.3 }) + hatch(front, 0.06, 5, 8006, { cluster: 3, skip: 0.7, trim: 0.6 }),
		ink: line([[-6, COUNTER], [W / 2, COUNTER - 1], [W + 6, COUNTER + 1]], { w: 1.6, seed: 8007, over: 1 }) + line([[-6, EDGE], [W / 2, EDGE + 1.5], [W + 6, EDGE]], { w: 2.4, heavy: 1.2, seed: 8008, over: 1 }),
		shadow: hatch([[TRAY.x0 - 6, TRAY.y1 - 4], [TRAY.x1 + 40, TRAY.y1 - 4], [TRAY.x1 + 70, EDGE - 2], [TRAY.x0 + 20, EDGE - 2]], 0.08, 1.7, 8009, { cluster: 4, skip: 0.12, trim: 0.3 }) + hatch([[TRAY.x1, 150], [TRAY.x1 + 26, 160], [TRAY.x1 + 34, TRAY.y1], [TRAY.x1, TRAY.y1]], 1.45, 2.2, 8010, { cluster: 4, skip: 0.25, trim: 0.3 }),
	};
}

/** The header card: wavy top, big carnival lettering, a cream swoosh with halftone, faces, the eye and stars, worn and creased, held up by a strip of old tape. */
function cardArt() {
	const { x0, x1, top } = CARD;
	const outlinePts: P[] = [...curve([[x0, top + 52], [x0 + 70, top + 18], [x0 + 170, top + 4], [x0 + 260, top + 20], [x0 + 340, top + 2], [x1 - 20, top + 10], [x1, top + 40]], 8), [x1, TRAY.back + 4], [x0, TRAY.back + 4]];
	const swoosh: P[] = [...curve([[x1, 168], [620, 200], [560, 262], [520, 330], [x0 + 10, 380]], 8), ...curve([[x0 + 10, 446], [520, 400], [580, 330], [640, 268], [x1, 238]], 8)];
	const faces = [face(560, 300, 22, false, 8120), face(612, 268, 22, true, 8140)];
	const look = eye(640, 380, 22, 8160);
	const stars = [star5(x1 - 40, 126, 12, 0.2), star5(x0 + 16, 120, 9), star5(548, 430, 9, 0.4)];
	const sparks = [sparkle(x1 - 24, 186, 14), sparkle(530, 370, 11), sparkle(658, 450, 10)];
	const crease: P[] = [[x1 - 70, top + 8], [x1 - 140, 220], [x1 - 166, 300]];
	const tape: P[] = [[x0 - 14, top + 54], [x0 + 26, top + 26], [x0 + 48, top + 58], [x0 + 6, top + 86]];
	const torn: P[] = [[x1, 300], [x1 - 6, 312], [x1 - 2, 322], [x1 - 9, 336], [x1 - 3, 348], [x1 - 7, 362], [x1, 372]];
	return {
		red: wash(outlinePts, 8101, 0.5, 1.4),
		cream: shape(swoosh),
		dots: halftone(swoosh, 8102, 7, 2.6, [x0 + 60, 420], 360),
		wear: specks(outlinePts, 8103, 120, 2.2) + specks([[x1 - 40, top + 10], [x1, top + 40], [x1, top + 90], [x1 - 30, top + 60]], 8104, 18, 2.6) + stroke(crease, { w: 2.4, seed: 8105, over: 0 }),
		letters: brush('ONE WISH', { x: 292, y: 52, h: 56, seed: 8106, gap: 0.12, arch: 0.9, lean: -0.012, weight: 0.27 }),
		shadowAt: [at(4), at(4)] as P,
		faces: faces.map((f) => f.skin).join(''),
		cheeks: faces.map((f) => f.cheeks).join(''),
		faceInk: faces.map((f) => f.ink).join(''),
		marks: [...stars, ...sparks].map((s) => shape(s)).join('') + look.white,
		markInk: [...stars, ...sparks].map((s, i) => outline(s, { w: 1, seed: 8170 + i })).join('') + look.ink + look.irisInk + outline(heart(590, 226, 9), { w: 1, seed: 8180 }),
		iris: look.iris,
		torn: shape(torn),
		tornInk: line(torn, { w: 0.9, seed: 8187 }) + line(Array.from({ length: 12 }, (_, i): P => [x1 - 3 - (i % 2) * 2.6, 304 + i * 5.6]), { w: 0.6, seed: 8188 }),
		tape: shape(tape),
		tapeInk: outline(tape, { w: 0.8, seed: 8181 }) + hatch(tape, 0.6, 3, 8182, { cluster: 3, skip: 0.5 }),
		ink: outline(outlinePts, { w: 2, heavy: 1.4, seed: 8183 }) + line(swoosh.slice(0, 33), { w: 1, seed: 8184 }) + line(swoosh.slice(33), { w: 1, seed: 8185 }) + line(crease, { w: 0.6, seed: 8186 }),
	};
}

/** The packet standing in the left slot: stacked lettering, the swoosh, the window with its cellophane, side and top folds, scuffs. */
function packetArt() {
	const { w, h } = PACK;
	const m = (pts: P[]) => move(pts, toPack);
	const front: P[] = [[0, 6], [w * 0.5, 4.5], [w, 6], [w + 1, h * 0.5], [w, h], [0, h], [-1, h * 0.5]];
	const side: P[] = [[w, 6], [w + 14, 16], [w + 14, h], [w, h]];
	const flap: P[] = [[2, 6], [10, -6], [w + 8, -6], [w + 14, 16], [w, 6]];
	const wave: P[] = [...curve([[w, 110], [150, 150], [96, 214], [44, 290], [0, 316]], 8), ...curve([[0, 420], [62, 376], [118, 292], [164, 230], [w, 212]], 8)];
	const window: P[] = curve([[WIN.u0 + 16, WIN.v0], [WIN.u1 - 16, WIN.v0], [WIN.u1, WIN.v0 + 16], [WIN.u1, WIN.v1 - 16], [WIN.u1 - 16, WIN.v1], [WIN.u0 + 16, WIN.v1], [WIN.u0, WIN.v1 - 16], [WIN.u0, WIN.v0 + 16], [WIN.u0 + 16, WIN.v0]], 4);
	const stars = [star5(178, 140, 7, 0.3), sparkle(176, 392, 11), sparkle(22, 136, 10), star5(20, 256, 7)];
	const kid = face(175, 334, 13, false, 8220, toPack);
	const dotted: P[] = [[0, 130], [80, 130], [40, 250], [0, 300]];
	return {
		shadow: hatch(m([[w, 20], [w + 14, 30], [w + 30, 40], [w + 30, h], [w + 14, h]]), 1.45, 1.7, 8201, { cluster: 4, skip: 0.15, trim: 0.25 }),
		side: shape(m(side)),
		sideTone: hatch(m(side), 1.2, 1.6, 8202, { cluster: 4, skip: 0.1 }),
		flap: shape(m(flap)),
		ground: shape(m(front)),
		red: wash(m(wave), 8203, 0.4, 1.1),
		dots: halftone(m(dotted), 8204, 6, 2.3, toPack([0, 220]), 140) + halftone(m([[w, 230], [w, 400], [130, 400]]), 8209, 6, 2.2, toPack([w, 330]), 120),
		wear: specks(m(wave), 8205, 50, 1.8) + specks(m([[0, 6], [26, 6], [16, 30], [0, 34]]), 8206, 10, 2.4) + stroke(m([[w - 2, 10], [w - 3, h]]), { w: 1.3, seed: 8208, over: 0 }),
		scuff: hatch(m([[0, 6], [30, 6], [0, 40]]), 0.9, 1.6, 8207, { cluster: 3, skip: 0.3 }) + hatch(m([[w, h - 70], [w, h], [w - 40, h]]), 0.7, 1.8, 8211, { cluster: 3, skip: 0.3 }),
		letters:
			brush('ONE', { x: 30, y: 22, h: 44, seed: 8209, gap: 0.14, arch: 0.6, weight: 0.27, to: toPack }) +
			brush('WISH', { x: 14, y: 76, h: 44, seed: 8210, gap: 0.12, arch: 0.6, weight: 0.27, to: toPack }),
		shadowAt: [at(3.4), at(3.4)] as P,
		faces: kid.skin,
		cheeks: kid.cheeks,
		faceInk: kid.ink,
		marks: stars.map((s) => shape(m(s))).join(''),
		markInk: stars.map((s, i) => outline(m(s), { w: 0.9, seed: 8230 + i })).join(''),
		inside: shape(m(window)),
		insideTone: hatch(m(window), 1.2, 3.4, 8240, { cluster: 3, skip: 0.45, trim: 0.35 }) + hatch(m([[WIN.u0, WIN.v1 - 40], [WIN.u1, WIN.v1 - 40], [WIN.u1, WIN.v1], [WIN.u0, WIN.v1]]), 0.2, 1.8, 8241, { cluster: 4, skip: 0.15 }),
		cello: [0, 1, 2].map((k) => stroke(m([[WIN.u0 + 12 + k * 13, WIN.v0 + 60 + k * 14], [WIN.u0 + 34 + k * 13, WIN.v0 + 18 + k * 14]]), { w: 1.4 - k * 0.3, seed: 8242 + k, over: 0.2 })).join(''),
		ink:
			outline(m(front), { w: 2, heavy: 1.4, seed: 8250 }) +
			outline(m(side), { w: 1.5, heavy: 1, seed: 8251 }) +
			outline(m(flap), { w: 1.3, seed: 8252 }) +
			line(m(wave.slice(0, 33)), { w: 1, seed: 8253 }) +
			line(m(wave.slice(33)), { w: 1, seed: 8254 }) +
			outline(m(window), { w: 1.8, heavy: 1.3, seed: 8255 }),
		pivot: [at(PACK.x + STICK.u), at(PACK.y + (STICK.v0 + STICK.v1) / 2)] as P,
	};
}

/** The stick standing behind the window, whole. */
function stickArt() {
	const run = Array.from({ length: 13 }, (_, i): P => [STICK.u + Math.sin(i * 1.3) * 2.2, STICK.v0 + ((STICK.v1 - STICK.v0) * i) / 12]);
	const s = willow(move(run, toPack), STICK.r, 8300, [0.22, 0.58, 0.86]);
	return { fill: s.fill, tone: s.tone, sheen: s.sheen, pale: s.pale, ink: s.ink + s.marks + s.cores };
}

/** After the snap: the bottom half still stands with its splintered top; the top half has slid down and leans across it; crumbs of bark at the bottom. */
function halvesArt() {
	const lower = Array.from({ length: 7 }, (_, i): P => [STICK.u + Math.sin((12 - i) * 1.3) * 2.2, STICK.v1 - ((STICK.v1 - 262) * i) / 6]);
	const upper = Array.from({ length: 7 }, (_, i): P => [62 + (66 * i) / 6, 214 + (70 * i) / 6 + Math.sin(i) * 1.5]);
	const a = brokenHalf(move(lower, toPack), STICK.r, 8350, [0.4]);
	const b = brokenHalf(move(upper, toPack), STICK.r, 8400, [0.55]);
	const crumbs = [[70, 364, 3], [84, 368, 2.2], [126, 366, 2.6], [136, 362, 1.8], [110, 369, 2]].map(([u, v, r]) => move(ellipse(u!, v!, r!, r! * 0.7, 6), toPack));
	return {
		fill: a.fill + b.fill,
		inner: a.inner + b.inner,
		tone: a.tone + b.tone,
		sheen: a.sheen + b.sheen,
		pale: a.pale + b.pale,
		crumbs: crumbs.map((c) => shape(c)).join(''),
		ink: a.ink + a.marks + a.cores + b.ink + b.marks + b.cores + crumbs.map((c, i) => outline(c, { w: 0.6, seed: 8450 + i })).join(''),
	};
}

/** The tray: worn red front panel with small print and a biro price sticker, corrugated top edge, the back wall seen inside the empty slot. */
function trayArt() {
	const { x0, x1, y0, y1, back } = TRAY;
	const panel: P[] = [[x0, y0 + 2], [x0 + 200, y0], [x1, y0 + 1], [x1 + 1, (y0 + y1) / 2], [x1, y1], [x0, y1], [x0 - 1, (y0 + y1) / 2]];
	const inside: P[] = [[SLOT.x0, back], [SLOT.x1, back], [SLOT.x1, y0 + 2], [SLOT.x0, y0 + 2]];
	const divider: P[] = [[SLOT.x0 - 12, back + 6], [SLOT.x0, back], [SLOT.x0, y0 + 2], [SLOT.x0 - 12, y0 + 2]];
	const flute = Array.from({ length: 46 }, (_, i): P => [x0 + 4 + i * ((x1 - x0 - 8) / 45), y0 + 4 + (i % 2 ? 2.4 : -0.6)]);
	const sticker: P[] = move(curve([[0, 4], [4, 0], [62, 0], [66, 4], [66, 36], [62, 40], [22, 40], [10, 30], [4, 40], [0, 36], [0, 4]], 3), place(612, 562, -0.12));
	const peel: P[] = move([[10, 30], [22, 40], [4, 40]], place(612, 562, -0.12));
	return {
		inside: shape(inside) + shape(divider),
		insideTone: hatch(inside, 0.12, 1.6, 8501, { cluster: 4, skip: 0.1, trim: 0.2 }) + hatch([[SLOT.x0, back + 20], [SLOT.x1, back + 20], [SLOT.x1, y0 + 2], [SLOT.x0, y0 + 2]], 1.4, 1.5, 8502, { cluster: 4, skip: 0.05 }) + hatch(divider, 1.3, 1.6, 8503, { cluster: 3, skip: 0.1 }),
		insideInk: line([[SLOT.x0, back], [SLOT.x1, back + 1]], { w: 1.2, seed: 8504 }) + line(Array.from({ length: 30 }, (_, i): P => [SLOT.x0 + 2 + i * 5.8, back + 3 + (i % 2 ? 2 : -0.4)]), { w: 0.7, seed: 8505 }) + outline(divider, { w: 1.1, seed: 8506 }),
		red: wash(panel, 8507, 0.5, 1.2),
		wear: specks(panel, 8508, 70, 2) + specks([[x0, y1 - 18], [x0 + 30, y1], [x0, y1]], 8509, 12, 2.6) + specks([[x1 - 26, y0], [x1, y0], [x1, y0 + 24]], 8510, 12, 2.6),
		print: scrawl('AMAZE YOUR FRIENDS!', { x: 270, y: 578, h: 17, seed: 8511, gap: 0.22, pen: 2.6, jitter: 0.6 }),
		flute: line(flute, { w: 0.7, seed: 8512, over: 0.2 }),
		sticker: shape(sticker),
		peel: shape(peel),
		price: scrawl('25¢', { x: 624, y: 568, h: 24, seed: 8513, gap: 0.12, pen: 2, jitter: 1.4, to: (p) => place(0, 0, -0.12)([p[0] - 612, p[1] - 562]).map((v, k) => v + (k === 0 ? 612 : 562)) as P }),
		ink:
			outline(panel, { w: 2, heavy: 1.5, seed: 8514 }) +
			line([[x0 + 4, y0 + 8], [x1 - 4, y0 + 9]], { w: 0.8, seed: 8515 }) +
			outline(sticker, { w: 0.9, seed: 8516 }) +
			outline(peel, { w: 0.7, seed: 8517 }) +
			hatch(peel, 0.4, 1.2, 8518, { cluster: 3 }),
	};
}

/** The shop cat: asleep in a loaf on the counter, or, once the wish lands, wedged in the empty slot with wide eyes and its paws over the edge. */
function catArt() {
	const loaf: P[] = curve([[742, 616], [736, 586], [756, 554], [800, 540], [860, 542], [912, 556], [940, 584], [936, 616], [742, 616]], 8);
	const sleepHead: P[] = curve([[748, 612], [740, 582], [760, 560], [796, 556], [814, 576], [808, 606], [780, 616], [748, 612]], 5);
	const sleepEars: P[][] = [[[754, 568], [756, 542], [774, 558]], [[784, 556], [800, 536], [806, 562]]];
	const tail: P[] = [...offset(curve([[936, 604], [920, 622], [860, 624], [800, 618]], 6), 6), ...offset(curve([[936, 604], [920, 622], [860, 624], [800, 618]], 6), -6).reverse()];
	const stripes = [[850, 548], [876, 552], [902, 562]].map(([x, y]) => [[x!, y!], [x! - 6, y! + 22]] as P[]);
	const head: P[] = curve([[548, 542], [538, 500], [552, 462], [590, 448], [628, 462], [642, 500], [632, 542]], 8);
	const ears: P[][] = [[[552, 470], [548, 420], [584, 452]], [[598, 452], [634, 420], [630, 470]]];
	const eyes = [-1, 1].map((d) => ellipse(590 + d * 20, 494, 14, 16, 16));
	const pupils = [-1, 1].map((d) => ellipse(590 + d * 20, 496, 3.2, 4.4, 8));
	const paws = [-1, 1].map((d) => curve([[590 + d * 34 - 16, 552], [590 + d * 34 - 14, 538], [590 + d * 34, 532], [590 + d * 34 + 14, 538], [590 + d * 34 + 16, 552]], 4));
	const toes = [-1, 1].flatMap((d) => [-6, 0, 6].map((k) => [[590 + d * 34 + k, 536], [590 + d * 34 + k, 544]] as P[]));
	const whiskers = [-1, 1].flatMap((d) => [-4, 4].map((k) => curve([[590 + d * 12, 520 + k], [590 + d * 40, 516 + k * 2], [590 + d * 64, 518 + k * 3.4]], 3)));
	const hairs = [[812, 606, 0.3], [836, 600, -0.4], [868, 608, 0.6], [900, 604, -0.2]].map(([x, y, a]) => curve([[x!, y!], [x! + 6, y! - 4 + a! * 6], [x! + 12, y! + a! * 4]], 3));
	return {
		sleepShadow: hatch(ellipse(842, 620, 112, 10, 20), 0.05, 1.6, 8601, { cluster: 4, skip: 0.1 }),
		sleepFill: shape(loaf) + shape(sleepHead) + sleepEars.map((e) => shape(e)).join('') + shape(tail),
		sleepTone: hatch([[800, 600], [940, 584], [936, 616], [800, 616]], 1.2, 2.2, 8602, { cluster: 4, skip: 0.25 }) + hatch(loaf, 2.1, 4, 8603, { cluster: 3, skip: 0.55, trim: 0.4 }),
		sleepInk:
			outline(loaf, { w: 1.8, heavy: 1.3, seed: 8604 }) +
			outline(sleepHead, { w: 1.6, heavy: 1, seed: 8605 }) +
			sleepEars.map((e, i) => outline(e, { w: 1.3, seed: 8606 + i })).join('') +
			outline(tail, { w: 1.4, heavy: 1, seed: 8608 }) +
			stripes.map((s, i) => stroke(s, { w: 2.2, seed: 8609 + i, over: 0.2 })).join('') +
			[-1, 1].map((d) => line(curve([[780 + d * 12 - 6, 584], [780 + d * 12, 588], [780 + d * 12 + 6, 584]], 3), { w: 1.2, seed: 8612 + d, over: 0.2 })).join('') +
			stroke([[752, 596], [760, 597]], { w: 1, seed: 8615, over: 0 }),
		zs: scrawl('Z', { x: 812, y: 506, h: 14, seed: 8616, pen: 1.6 }) + scrawl('Z', { x: 830, y: 486, h: 10, seed: 8617, pen: 1.3 }),
		hairs: hairs.map((h, i) => line(h, { w: 0.9, seed: 8618 + i, over: 0.3 })).join(''),
		upFill: shape(head) + ears.map((e) => shape(e)).join('') + paws.map((p) => shape(p)).join(''),
		upWash: wash([[548, 542], [538, 500], [548, 420], [570, 446], [610, 446], [634, 420], [642, 500], [632, 542]], 8630, 3, 3) + paws.map((p, i) => wash(p, 8631 + i, 2, 2)).join(''),
		upTone: hatch([[548, 546], [540, 510], [560, 520], [620, 524], [640, 510], [632, 546]], 0.2, 2, 8633, { cluster: 4, skip: 0.2 }),
		eyes: eyes.map((e) => shape(e)).join(''),
		pupils: pupils.map((p) => shape(p)).join(''),
		upInk:
			outline(head, { w: 1.9, heavy: 1.3, seed: 8634 }, false) +
			ears.map((e, i) => outline(e, { w: 1.5, seed: 8635 + i })).join('') +
			ears.map((e, i) => line([[e[0]![0] + 6 * (i ? -1 : 1), e[0]![1] - 4], [e[1]![0], e[1]![1] + 14]], { w: 0.7, seed: 8637 + i })).join('') +
			eyes.map((e, i) => outline(e, { w: 1.4, seed: 8639 + i })).join('') +
			outline([[584, 516], [596, 516], [590, 522]], { w: 1.2, seed: 8641 }) +
			line(curve([[576, 532], [584, 536], [590, 530], [596, 536], [604, 532]], 3), { w: 1.1, seed: 8642, over: 0.2 }) +
			whiskers.map((wk, i) => line(wk, { w: 0.7, seed: 8643 + i, over: 0.3 })).join('') +
			[0, 1, 2].map((k) => stroke([[574 + k * 16, 456], [576 + k * 16, 472]], { w: 2, seed: 8650 + k, over: 0.2 })).join('') +
			paws.map((p, i) => line(p, { w: 1.4, seed: 8653 + i })).join('') +
			toes.map((t, i) => stroke(t, { w: 0.9, seed: 8655 + i, over: 0 })).join(''),
		pivot: [at(590), at(560)] as P,
	};
}

/** The window as CSS percentages of the figure, for the press laid over it. */
const spot = (x0: number, y0: number, x1: number, y1: number) => `left:${r((x0 - VIEW.x0) / (W - VIEW.x0))}%;top:${r(y0 / VIEW.y1)}%;width:${r((x1 - x0) / (W - VIEW.x0))}%;height:${r((y1 - y0) / VIEW.y1)}%`;
const r = (v: number) => Math.round(v * 1000) / 10;

/** The whole figure, frozen into wish-counter.art.ts. */
export function drawing() {
	return {
		left: at(VIEW.x0),
		width: at(W - VIEW.x0),
		height: at(VIEW.y1),
		shop: shopArt(),
		card: cardArt(),
		tray: trayArt(),
		packet: packetArt(),
		stick: stickArt(),
		halves: halvesArt(),
		cat: catArt(),
		press: spot(PACK.x + WIN.u0 - 14, PACK.y + WIN.v0 - 14, PACK.x + WIN.u1 + 14, PACK.y + WIN.v1 + 14),
	};
}
