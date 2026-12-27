// The back of a novelty wish packet lying flat: three printed how-to panels, the warning banner, the printed eye, and a real willow stick taped across the lower third.
import { seeded } from '../../ink/ink.ts';
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { asterisk, fibres, halftone, heart, letters, sparkle, splinters, spiral, star5, tube, wear, willow } from './print.ts';

export const W = 1000;
export const H = 516;
const PK = { x0: 40, y0: 40, x1: 960, y1: 470 };
const SEAM = 68;
const STICK_Y = 382;
const BREAK = 500;
/** Where the tape holds each half, so a snapped half swings about it. */
const TAPES: readonly P[] = [[215, 382], [785, 380]];
const EYE: P = [884, 296];
const STAR: P = [914, 384];
const PANELS = [
	{ x0: 98, x1: 356, word: 'HOLD IT' },
	{ x0: 372, x1: 630, word: 'WISH' },
	{ x0: 646, x1: 904, word: 'SNAP!' },
] as const;
const PY0 = 102;
const PY1 = 262;
/** Each panel's drawing is laid out in a 190-unit panel and fitted into the real one about its centre. */
const FIT = 0.9;
const fit = (pts: P[]): P[] =>
	pts.map(([x, y]) => {
		const c = x < 364 ? 227 : x < 638 ? 501 : 775;
		return [c + (x - c) * FIT, 164 + (y - 190) * FIT];
	});

const merge = <T extends Record<string, string>>(parts: T[]): T => {
	const out: Record<string, string> = {};
	for (const part of parts) for (const [k, v] of Object.entries(part)) out[k] = (out[k] ?? '') + v;
	return out as T;
};

function card() {
	const { x0, y0, x1, y1 } = PK;
	const body: P[] = [[x0 + 3, y0], [x1 - 6, y0 + 1], [x1, y0 + 6], [x1 + 1, y1 - 4], [x1 - 5, y1], [x0 + 4, y1 + 1], [x0, y1 - 5], [x0 - 1, y0 + 5]];
	const side: P[] = [[x0, y1 - 2], [x1 + 1, y1 - 2], [x1 + 4, y1 + 14], [x0 + 3, y1 + 15]];
	const end: P[] = [[x1, y0 + 4], [x1 + 6, y0 + 10], [x1 + 5, y1 + 13], [x1, y1]];
	const shadow: P[] = [[x0 + 14, y1 + 12], [x1 + 4, y1 + 12], [x1 + 30, y1 + 40], [x0 + 40, y1 + 42]];
	const shadowSide: P[] = [[x1 + 5, y0 + 18], [x1 + 24, y0 + 40], [x1 + 30, y1 + 40], [x1 + 4, y1 + 14]];
	const header: P[] = [[x0, y0], [x1, y0], [x1, 90], [x0, 91]];
	const footer: P[] = [[x0, 448], [x1, 447], [x1, y1], [x0, y1]];
	return {
		paper: shape(body),
		side: shape(side) + shape(end),
		sideTone: hatch(side, 0.04, 2.2, 7001, { cluster: 5, skip: 0.1, trim: 0.15 }) + hatch(end, 1.5, 2.2, 7002, { cluster: 4, skip: 0.1 }),
		shadow: hatch(shadow, 0.6, 2.6, 7003, { cluster: 5, skip: 0.2, trim: 0.35 }) + hatch(shadow, -0.5, 3.4, 7004, { cluster: 4, skip: 0.4, trim: 0.5 }) + hatch(shadowSide, 0.9, 2.8, 7005, { cluster: 4, skip: 0.25, trim: 0.4 }),
		ink:
			outline(body, { w: 2.2, heavy: 1.8, seed: 7010 }) +
			line([[x0 + 2, y1 + 14], [x1 + 4, y1 + 14]], { w: 1.8, heavy: 1, seed: 7011, over: 1 }) +
			line([[x1 + 6, y0 + 10], [x1 + 5, y1 + 13]], { w: 1.4, seed: 7012, over: 1 }) +
			// The glued seam of the carton, and its lip's thin shadow.
			line([[SEAM, y0 + 2], [SEAM + 1, y1 - 2]], { w: 1.2, seed: 7013, over: 0.5 }) +
			line([[SEAM + 4, y0 + 60], [SEAM + 4, y1 - 30]], { w: 0.5, seed: 7014, over: 0.3 }) +
			// A crease across the card where it was once bent, and two scuffed corners.
			stroke([[x1 - 24, y0 + 2], [x1 - 2, y0 + 24]], { w: 0.8, seed: 7016, over: 0.2 }) +
			stroke([[x0 + 2, y1 - 22], [x0 + 20, y1 - 2]], { w: 0.7, seed: 7017, over: 0.2 }),
		seamTone: hatch([[SEAM + 1, y0 + 4], [SEAM + 7, y0 + 4], [SEAM + 7, y1 - 4], [SEAM + 1, y1 - 4]], 1.1, 2.4, 7018, { cluster: 4, skip: 0.3 }),
		header: shape(header),
		footer: shape(footer),
		crease: stroke(curve([[x0 + 2, 185], [300, 192], [600, 187], [x1, 196]], 10), { w: 2.6, seed: 7019, over: 0.2, wobble: 1 }),
		grain: fibres(x0, y0, x1, y1, 480, 7020),
	};
}

function headerArt() {
	const word = letters('ONE WISH', { x: 500, y: 81, size: 34, seed: 7100, arc: 0.1, weight: 0.27, track: 0.26 });
	const marks: P[][] = [];
	let lines = '';
	const xs = [96, 150, 204, 258, 742, 796, 850, 904];
	xs.forEach((x, k) => {
		const y = 65 + (k % 2 ? 4 : -4);
		if (k % 4 === 0) marks.push(sparkle(x, y, 15, 0.2));
		else if (k % 4 === 1) marks.push(heart(x, y, 10));
		else if (k % 4 === 2) lines += stroke(spiral(x, y, 12), { w: 3, seed: 7110 + k, over: 0.2 });
		else lines += asterisk(x, y, 10, 7120 + k * 3);
	});
	return { word, marks: marks.map((m) => shape(m)).join(''), lines, marksInk: marks.map((m, i) => outline(m, { w: 0.8, seed: 7130 + i })).join('') };
}

/** Cartoon gloved hand gripping a rod, as the old how-to sheets drew it: a mitten palm with finger bumps over the rod and a cuff below. */
function mitt(cx: number, cy: number, dir: number, seed: number) {
	const palm = fit(ellipse(cx, cy + 8, 22, 18, 24));
	const fingers = [0, 1, 2, 3].map((k) => fit(ellipse(cx - dir * 13 + dir * k * 8.5, cy - 4, 6, 9, 12)));
	const thumb = fit(ellipse(cx + dir * 19, cy - 3, 6.5, 10, 12));
	const cuff = fit([[cx - 14, cy + 22], [cx + 14, cy + 22], [cx + 16 + dir * 4, cy + 50], [cx - 16 + dir * 4, cy + 50]]);
	const glove = shape(palm) + fingers.map((f) => shape(f)).join('') + shape(thumb);
	return {
		glove,
		cuff: shape(cuff),
		ink: outline(palm, { w: 1.5, heavy: 1, seed }) + fingers.map((f, k) => outline(f, { w: 1.1, seed: seed + 1 + k })).join('') + outline(thumb, { w: 1.1, seed: seed + 6 }) + outline(cuff, { w: 1.4, seed: seed + 7 }) + stroke(fit([[cx - 8, cy + 14], [cx + 2, cy + 16]]), { w: 0.8, seed: seed + 8, over: 0.2 }),
		cuffTone: hatch(cuff, 0.8, 3, seed + 9, { cluster: 3, skip: 0.2 }),
	};
}

function panelsArt() {
	const frames = PANELS.map((p) => box(p.x0, PY0, p.x1, PY1, 10, 3));
	const words = PANELS.map((p, k) => letters(p.word, { x: (p.x0 + p.x1) / 2, y: 252, size: 24, seed: 7200 + k * 50, weight: 0.26, slant: 0.1, track: 0.24 }));
	const badges = PANELS.map((p) => ellipse(p.x0 + 22, PY0 + 22, 15, 15, 20));
	const numbers = PANELS.map((p, k) => letters(String(k + 1), { x: p.x0 + 22, y: PY0 + 30, size: 17, seed: 7350 + k, weight: 0.26, track: 0 }));
	const corner = PANELS.map((p, k) => halftone(box(p.x0 + 4, PY0 + 4, p.x1 - 4, PY0 + 130), 7, ([x, y]) => 1 - Math.hypot(x - p.x1, y - PY0) / 160, 7400 + k));

	// 1: two gloved hands hold the stick by its ends.
	const rod1 = fit(tube(curve([[140, 188], [190, 184], [230, 189], [270, 185], [318, 187]], 6), () => 5));
	const left = mitt(168, 188, 1, 7500);
	const right = mitt(290, 186, -1, 7520);
	// 2: a kid with eyes shut tight, wishing, and a star in the thought bubble.
	const face = fit(ellipse(482, 200, 40, 42, 32));
	const hair = fit(curve([[444, 196], [440, 166], [462, 152], [492, 150], [516, 160], [524, 186], [512, 176], [500, 170], [486, 172], [470, 168], [456, 178], [444, 196]], 4));
	const curl = fit(curve([[486, 152], [480, 138], [492, 132], [498, 142], [490, 146]], 5));
	const thought = [fit(ellipse(530, 178, 5, 5, 10)), fit(ellipse(544, 162, 7.5, 7, 12))];
	const wishStar = fit(star5(580, 136, 26, 0.1));
	// 3: the stick snapped in a V with a comic burst behind the break.
	const burst = fit(
		Array.from({ length: 18 }, (_, i): P => {
			const a = (i / 18) * Math.PI * 2;
			const r = i % 2 ? 22 : 44 + (i % 4) * 4;
			return [775 + Math.cos(a) * r * 1.3, 192 + Math.sin(a) * r];
		}),
	);
	const halfL = fit(tube(curve([[692, 222], [730, 208], [768, 190]], 6), (t) => 6 - t));
	const halfR = fit(tube(curve([[782, 190], [818, 207], [858, 220]], 6), (t) => 5 + t));
	const rays = Array.from({ length: 6 }, (_, k) => {
		const a = -Math.PI + 0.35 + k * 0.48;
		return stroke(fit([[775 + Math.cos(a) * 34, 176 + Math.sin(a) * 26], [775 + Math.cos(a) * 52, 176 + Math.sin(a) * 40]]), { w: 2, seed: 7640 + k, over: 0.3 });
	}).join('');
	const chips = [fit(ellipse(806, 150, 3, 1.6, 6)), fit(ellipse(746, 146, 2.6, 1.4, 6)), fit(ellipse(822, 170, 2, 1.2, 6))];
	const eyes = [460, 490].map((x) => fit(curve([[x, 196], [x + 8, 202], [x + 16, 196]], 4)));
	const lashes = [0, 1, 2].flatMap((k) => [fit([[463 + k * 5, 202], [461 + k * 6, 208]]), fit([[493 + k * 5, 202], [492 + k * 6, 208]])]);

	return {
		frames: frames.map((f, k) => outline(f, { w: 2, heavy: 1.2, seed: 7600 + k })).join(''),
		words: merge(words),
		badges: badges.map((b) => shape(b)).join(''),
		badgeInk: badges.map((b, k) => outline(b, { w: 1.1, seed: 7620 + k })).join(''),
		numbers: merge(numbers),
		corner: merge(corner),
		rod1: shape(rod1),
		rod1Ink: outline(rod1, { w: 1.3, heavy: 1, seed: 7630 }) + outline(fit(ellipse(230, 188, 2.5, 1.5, 8)), { w: 1, seed: 7631 }),
		gloves: left.glove + right.glove,
		cuffs: left.cuff + right.cuff,
		gloveInk: left.ink + right.ink,
		cuffTone: left.cuffTone + right.cuffTone,
		faceInk:
			outline(face, { w: 1.6, heavy: 1.2, seed: 7650 }) +
			eyes.map((e, k) => line(e, { w: 1.6, seed: 7651 + k, over: 0.2 })).join('') +
			lashes.map((l, k) => stroke(l, { w: 0.8, seed: 7653 + k, over: 0.1 })).join('') +
			line(fit(curve([[470, 222], [483, 230], [496, 222]], 4)), { w: 1.4, seed: 7659, over: 0.2 }) +
			stroke(fit([[481, 206], [478, 214], [484, 215]]), { w: 0.9, seed: 7660, over: 0.1 }) +
			outline(hair, { w: 1.3, seed: 7661 }) +
			line(curl, { w: 1.3, seed: 7662, over: 0.2 }) +
			thought.map((t, k) => outline(t, { w: 1, seed: 7663 + k })).join('') +
			outline(wishStar, { w: 1.4, heavy: 0.8, seed: 7666 }),
		hair: shape(hair),
		cheeks: merge([halftone(fit(ellipse(458, 214, 9, 6, 12)), 3, () => 0.6, 7670), halftone(fit(ellipse(506, 214, 9, 6, 12)), 3, () => 0.6, 7671)]),
		wishStar: shape(wishStar),
		burst: shape(burst),
		burstInk: outline(burst, { w: 1.2, seed: 7680 }),
		halves: shape(halfL) + shape(halfR),
		halvesInk: outline(halfL, { w: 1.3, heavy: 1, seed: 7681 }) + outline(halfR, { w: 1.3, heavy: 1, seed: 7682 }) + rays + chips.map((c, k) => outline(c, { w: 1, seed: 7683 + k })).join(''),
	};
}

function bannerArt() {
	const x0 = 118;
	const x1 = 818;
	const y0 = 274;
	const y1 = 322;
	const ribbon: P[] = [[x0, y0], [x1, y0 - 2], [x1 - 18, (y0 + y1) / 2], [x1, y1], [x0, y1 + 1], [x0 + 18, (y0 + y1) / 2 + 1]];
	const word = letters('YOU ONLY GET ONE!', { x: (x0 + x1) / 2, y: 311, size: 29, seed: 7700, arc: -0.05, weight: 0.27, track: 0.26 });
	return { ribbon: shape(ribbon), ink: outline(ribbon, { w: 1.8, heavy: 1.2, seed: 7710 }), tone: hatch(ribbon, -0.9, 6, 7711, { cluster: 3, skip: 0.6, trim: 0.5 }), word };
}

/** The printed eye: shut, then open with its iris inked in and rays round it. */
function eyeArt() {
	const [cx, cy] = EYE;
	const almond: P[] = [...curve([[cx - 40, cy], [cx, cy - 24], [cx + 40, cy]], 10), ...curve([[cx + 40, cy], [cx, cy + 20], [cx - 40, cy]], 10).slice(1)];
	const tail = curve([[cx - 14, cy + 18], [cx - 16, cy + 36], [cx - 2, cy + 42], [cx + 6, cy + 32], [cx - 4, cy + 28]], 5);
	const brow = curve([[cx - 38, cy - 22], [cx, cy - 36], [cx + 42, cy - 22]], 8);
	const lid = curve([[cx - 40, cy], [cx, cy + 14], [cx + 40, cy]], 10);
	const rays = Array.from({ length: 5 }, (_, k) => {
		const a = -Math.PI / 2 + (k - 2) * 0.42;
		return stroke([[cx + Math.cos(a) * 46, cy + Math.sin(a) * 38], [cx + Math.cos(a) * 60, cy + Math.sin(a) * 50]], { w: 2.2, seed: 7760 + k, over: 0.3 });
	}).join('');
	return {
		shared: stroke(tail, { w: 3.4, seed: 7740, over: 0.3 }) + stroke(brow, { w: 3.6, seed: 7741, over: 0.4 }),
		sharedInk: line(tail, { w: 1, seed: 7742, over: 0.2 }) + line(brow, { w: 1, seed: 7743, over: 0.2 }),
		shut: line(lid, { w: 2.2, heavy: 1, seed: 7744, over: 0.6 }) + [-2, -1, 0, 1, 2].map((k) => stroke([[cx + k * 13, cy + 10 - Math.abs(k) * 2], [cx + k * 15, cy + 16 - Math.abs(k) * 2]], { w: 1.4, seed: 7745 + k, over: 0.1 })).join(''),
		white: shape(almond),
		iris: shape(ellipse(cx + 2, cy - 1, 13, 13, 18)),
		pupil: shape(ellipse(cx + 2, cy - 1, 6, 6, 12)),
		glint: shape(ellipse(cx + 6, cy - 5, 2.4, 2.4, 8)),
		open: outline(almond, { w: 2, heavy: 1.2, seed: 7750 }) + outline(ellipse(cx + 2, cy - 1, 13, 13, 18), { w: 1.2, seed: 7751 }) + rays,
	};
}

const Y = STICK_Y;
const RUN: P[] = [[140, Y + 6], [230, Y - 2], [330, Y + 4], [420, Y - 5], [500, Y], [590, Y - 6], [690, Y + 2], [790, Y - 4], [862, Y]];
const radius = (t: number) => 11.5 - t * 3.5 + Math.sin(t * 31) * 0.9;

function stickArt() {
	const run = curve(RUN, 10);
	const knobbly = (t: number) => radius(t) + (Math.abs(t - 0.36) < 0.02 ? 2 : 0) + (Math.abs(t - 0.7) < 0.02 ? 1.6 : 0);
	const stick = willow({ run, radius: knobbly, seed: 7800, knots: [0.36, 0.7], light: [500, Y - 40] });
	const cut = ellipse(140, Y + 6, 4.5, 11, 14);
	const bud = curve([[620, Y - 8], [628, Y - 18], [636, Y - 20]], 4);
	const shadow = tube(run.map(([x, y]): P => [x + 5, y + 11]), (t) => 9 - t * 3);
	const tray = tube(run, (t) => knobbly(t) + 9);
	return {
		...stick,
		cut: shape(cut),
		cutInk: outline(cut, { w: 1, seed: 7820 }) + outline(ellipse(140, Y + 6, 1.8, 4.5, 8), { w: 0.7, seed: 7821 }),
		bud: stroke(bud, { w: 4, seed: 7822, over: 0.2 }) + line(bud, { w: 0.9, seed: 7823, over: 0.2 }),
		shadow: hatch(shadow, 0.5, 1.8, 7824, { cluster: 4, skip: 0.1, trim: 0.2 }) + hatch(shadow, -0.6, 2.4, 7825, { cluster: 3, skip: 0.3 }),
		trayDots: merge([halftone(tray, 5.5, () => 0.4, 7827)]),
	};
}

/** The halves after the snap: each swung a little about its tape, splintered at the break. */
function halvesArt() {
	const swing = (pts: P[], about: P, deg: number): P[] => {
		const a = (deg * Math.PI) / 180;
		const c = Math.cos(a);
		const s = Math.sin(a);
		return pts.map(([x, y]) => [about[0] + (x - about[0]) * c - (y - about[1]) * s, about[1] + (x - about[0]) * s + (y - about[1]) * c]);
	};
	const full = curve(RUN, 10);
	const k = full.findIndex(([x]) => x >= BREAK);
	const leftRun = swing(full.slice(0, k - 2), TAPES[0] as P, -5);
	const rightRun = swing(full.slice(k + 2), TAPES[1] as P, 5.2);
	const n = full.length - 1;
	const lr = (t: number) => radius((t * (k - 2)) / n);
	const rr = (t: number) => radius((k + 1 + t * (n - k - 1)) / n);
	const left = willow({ run: leftRun, radius: lr, seed: 7900, knots: [0.75], light: [320, Y - 40] });
	const right = willow({ run: rightRun, radius: rr, seed: 7950, knots: [0.55], light: [680, Y - 40] });
	const lTip = leftRun.at(-1) as P;
	const rTip = rightRun[0] as P;
	const lj = splinters(lTip, 1, lr(1), 7990);
	const rj = splinters(rTip, -1, rr(0), 7995);
	const ends: P[][] = [[[lTip[0] - 2, lTip[1] - lr(1)], ...lj.jag, [lTip[0] - 2, lTip[1] + lr(1)]], [[rTip[0] + 2, rTip[1] - rr(0)], ...rj.jag, [rTip[0] + 2, rTip[1] + rr(0)]]];
	const crack: P = [(lTip[0] + rTip[0]) / 2, (lTip[1] + rTip[1]) / 2];
	const lines = Array.from({ length: 8 }, (_, i) => {
		const a = -Math.PI / 2 + (i - 3.5) * 0.36;
		return stroke([[crack[0] + Math.cos(a) * 26, crack[1] + Math.sin(a) * 22], [crack[0] + Math.cos(a) * 52, crack[1] + Math.sin(a) * 44]], { w: 2, seed: 8000 + i, over: 0.3 });
	}).join('');
	const rnd = seeded(8010);
	const bits = Array.from({ length: 5 }, (_, i) => {
		const p: P = [crack[0] + (rnd() - 0.5) * 60, crack[1] - 20 - rnd() * 30];
		return outline([[p[0], p[1]], [p[0] + 5, p[1] - 1], [p[0] + 4, p[1] + 2]], { w: 0.9, seed: 8020 + i });
	}).join('');
	return {
		fill: left.fill + right.fill,
		grain: left.grain + right.grain,
		knots: left.knots + right.knots,
		flecks: left.flecks + right.flecks,
		tone: left.tone + right.tone,
		ink: left.ink + right.ink,
		ends: ends.map((e) => shape(e)).join(''),
		endInk: ends.map((e, i) => line(e, { w: 1.3, seed: 8030 + i, over: 0.2 })).join('') + lj.fibre + rj.fibre,
		cut: shape(swing(ellipse(140, Y + 6, 4.5, 11, 14), TAPES[0] as P, -5)),
		burst: lines + bits,
	};
}

function tapeArt() {
	const strips = TAPES.map(([x, y], k) => {
		const tilt = k ? -0.06 : 0.07;
		const r = seeded(8100 + k);
		const edge = (y0: number, dir: number): P[] => Array.from({ length: 7 }, (_, i) => [x - 28 + i * (56 / 6) + tilt * dir * 30, y0 + (r() - 0.5) * 5]);
		return [...edge(y - 38, -1), ...edge(y + 38, 1).reverse()];
	});
	return {
		fill: strips.map((s) => shape(s)).join(''),
		ink: strips.map((s, k) => outline(s, { w: 0.8, seed: 8110 + k })).join(''),
		tone: strips.map((s, k) => hatch(s, 1.2, 4, 8120 + k, { cluster: 3, skip: 0.5, trim: 0.5 })).join(''),
		glint: TAPES.map(([x, y], k) => stroke([[x - 16, y + 28], [x - 4, y - 30]], { w: 1.4, seed: 8130 + k, over: 0.2 })).join(''),
	};
}

function motifsArt() {
	const fills: P[][] = [heart(96, 352, 9), sparkle(110, 426, 15, 0.1), heart(612, 338, 7), sparkle(402, 338, 11), sparkle(286, 432, 10), heart(708, 432, 8), heart(940, 440, 7)];
	const marks = asterisk(176, 338, 8, 8200) + asterisk(538, 432, 7, 8210) + asterisk(860, 336, 7, 8220) + asterisk(84, 296, 7, 8230) + stroke(spiral(462, 432, 9), { w: 2.4, seed: 8240, over: 0.2 }) + stroke(spiral(936, 340, 9), { w: 2.4, seed: 8241, over: 0.2 });
	return { fills: fills.map((f) => shape(f)).join(''), marks, ink: fills.map((f, i) => outline(f, { w: 0.7, seed: 8250 + i })).join('') };
}

/** The printed star that drops onto the card when the wish lands. */
function starArt() {
	const [cx, cy] = STAR;
	const star = star5(cx, cy, 30, 0.12);
	return {
		fill: shape(star),
		dots: merge([halftone(star, 4, ([, y]) => 0.25 + (y - cy + 30) / 70, 8300)]),
		shadow: stroke([...star, star[0] as P].map(([x, y]): P => [x + 3, y + 3]), { w: 2.6, seed: 8301, over: 0.2 }),
		ink: outline(star, { w: 1.6, heavy: 1.2, seed: 8302 }),
		thud: [-1, 1].map((d) => [0, 1, 2].map((k) => stroke([[cx + d * (36 + k * 3), cy + 18 - k * 12], [cx + d * (46 + k * 4), cy + 20 - k * 15]], { w: 1.3, seed: 8310 + k + (d > 0 ? 5 : 0), over: 0.2 })).join('')).join(''),
		origin: `${at(cx)}px ${at(cy + 30)}px`,
	};
}

/** A box in the scene as CSS percentages, for the button laid over it. */
const spot = (x0: number, y0: number, x1: number, y1: number) => `left:${(x0 / W) * 100}%;top:${(y0 / H) * 100}%;width:${((x1 - x0) / W) * 100}%;height:${((y1 - y0) / H) * 100}%`;

/** The whole figure, frozen into wish-packet.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		card: card(),
		header: headerArt(),
		panels: panelsArt(),
		banner: bannerArt(),
		eye: eyeArt(),
		motifs: motifsArt(),
		stick: stickArt(),
		halves: halvesArt(),
		tape: tapeArt(),
		star: starArt(),
		wear: wear(PK.x0, PK.y0, PK.x1, PK.y1, 1100, 8400),
		edgeWear: wear(PK.x0, PK.y0, PK.x1, PK.y1, 900, 8401, ([x, y]) => (Math.min(x - PK.x0, PK.x1 - x, y - PK.y0, PK.y1 - y) < 26 ? 0.9 : 0.02)),
		stickSpot: spot(128, 340, 874, 428),
	};
}
