// A bedroom desk at midnight under a jointed lamp: the torn-open wish packet in the pool of light, a hand holding the willow stick upright, and a phone face up in the dark.
import { seeded } from '../../ink/ink.ts';
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { asterisk, fibres, halftone, heart, letters, sparkle, splinters, tube, willow } from '../wish-packet/print.ts';

export const W = 1000;
export const H = 600;
const BACK = 300;
const FRONT = 560;
const POOL = { cx: 470, cy: 432, rx: 320, ry: 112 };
/** Where finger and thumb hold the stick, and its top. */
const GRIP: P = [602, 322];
const TOP: P = [594, 128];
const PHONE = { cx: 858, cy: 468, w: 124, h: 168, turn: 0.1 };
const PACK = { cx: 360, cy: 420, l: 320, w: 66, turn: -0.14, side: 13 };

const merge = <T extends Record<string, string>>(parts: T[]): T => {
	const out: Record<string, string> = {};
	for (const part of parts) for (const [k, v] of Object.entries(part)) out[k] = (out[k] ?? '') + v;
	return out as T;
};

const spin = (pts: P[], about: P, a: number): P[] => {
	const c = Math.cos(a);
	const s = Math.sin(a);
	return pts.map(([x, y]) => [about[0] + (x - about[0]) * c - (y - about[1]) * s, about[1] + (x - about[0]) * s + (y - about[1]) * c]);
};

/** A polygon with an elliptical hole, joined by a hairline cut so the scanline hatching skips the hole. */
const ringOf = (outer: P[], hole: P[]): P[] => [...outer, outer[0] as P, hole[0] as P, ...hole, hole[0] as P, outer[0] as P];

function roomArt() {
	const pool = ellipse(POOL.cx, POOL.cy, POOL.rx, POOL.ry, 48);
	const dusk = ellipse(POOL.cx + 10, POOL.cy + 6, POOL.rx * 1.3, POOL.ry * 1.45, 48);
	const desk: P[] = [[-20, BACK], [W + 20, BACK], [W + 20, FRONT], [-20, FRONT]];
	const front: P[] = [[-20, FRONT], [W + 20, FRONT], [W + 20, H + 10], [-20, H + 10]];
	const beam: P[] = [[236, 150], [372, 170], [800, BACK], [150, BACK]];
	const wall: P[] = [[-20, -10], [W + 20, -10], [W + 20, BACK], [800, BACK], [372, 170], [236, 150], [150, BACK], [-20, BACK]];
	// The far desk outside the dusk ring is darkest; the ring between the pool and the dark gets one direction only.
	const deskDark = ringOf(desk, dusk);
	const penumbra = ringOf(dusk, pool);
	return {
		pool: wash(pool, 9001, 6, 10),
		poolCore: wash(ellipse(POOL.cx - 30, POOL.cy - 10, POOL.rx * 0.55, POOL.ry * 0.55, 32), 9002, 4, 8),
		dark:
			hatch(wall, 0.85, 2.6, 9010, { cluster: 6, skip: 0.06, trim: 0.08 }) +
			hatch(wall, -0.75, 3, 9011, { cluster: 5, skip: 0.12, trim: 0.1 }) +
			hatch(wall, 0.12, 3.6, 9012, { cluster: 5, skip: 0.3, trim: 0.25 }) +
			hatch(deskDark, 0.06, 2.4, 9013, { cluster: 6, skip: 0.05, trim: 0.06 }) +
			hatch(deskDark, -0.9, 3.2, 9014, { cluster: 5, skip: 0.15, trim: 0.15 }) +
			hatch(front, 1.2, 2.2, 9015, { cluster: 6, skip: 0.04 }) +
			hatch(front, -0.4, 2.8, 9016, { cluster: 5, skip: 0.1 }),
		dusk: hatch(penumbra, 0.06, 3.6, 9017, { cluster: 4, skip: 0.35, trim: 0.4 }),
		beam: hatch(beam, 0.85, 7, 9018, { cluster: 3, skip: 0.55, trim: 0.5 }),
		grain: hatch(ellipse(POOL.cx, POOL.cy, POOL.rx * 0.95, POOL.ry * 0.9, 40), 0.02, 9, 9019, { cluster: 3, skip: 0.5, trim: 0.6, bow: 2 }),
		ink:
			line([[-20, BACK], [W / 2, BACK + 2], [W + 20, BACK - 1]], { w: 1.8, heavy: 1, seed: 9020, over: 1 }) +
			line([[-20, FRONT], [W / 2, FRONT + 1.5], [W + 20, FRONT]], { w: 2.4, heavy: 1.4, seed: 9021, over: 1 }),
	};
}

function lampArt() {
	const base = ellipse(140, 352, 70, 17, 32);
	const baseSide: P[] = [...ellipse(140, 352, 70, 17, 32).filter(([, y]) => y >= 352).sort((a, b) => b[0] - a[0]), [70, 364], [210, 364]];
	const plinth: P[] = [[70, 352], [210, 352], [210, 364], [70, 364]];
	const lower = tube([[150, 346], [118, 260], [96, 192]], () => 5);
	const upper = tube([[96, 192], [180, 148], [256, 120]], () => 4.5);
	const elbow = ellipse(96, 192, 9, 9, 14);
	const hinge = ellipse(258, 120, 8, 8, 12);
	// The shade is a cone pointing at the middle of the pool: narrow end at the hinge, open mouth toward the desk.
	const axis: P = [POOL.cx - 258, POOL.cy - 120];
	const len = Math.hypot(axis[0], axis[1]);
	const u: P = [axis[0] / len, axis[1] / len];
	const v: P = [-u[1], u[0]];
	const at2 = (d: number, r: number): P => [258 + u[0] * d + v[0] * r, 120 + u[1] * d + v[1] * r];
	const shade: P[] = [at2(6, -16), at2(6, 16), at2(74, 52), at2(74, -52)];
	const mouth: P[] = Array.from({ length: 28 }, (_, i) => {
		const a = (i / 28) * Math.PI * 2;
		const c = at2(74, Math.cos(a) * 52);
		return [c[0] + u[0] * Math.sin(a) * 16, c[1] + u[1] * Math.sin(a) * 16];
	});
	const bulb = ellipse(...at2(70, 0), 18, 16, 20);
	const spring = (from: P, to: P, seed: number) => {
		const pts: P[] = Array.from({ length: 22 }, (_, i) => {
			const t = i / 21;
			const nx = -(to[1] - from[1]);
			const ny = to[0] - from[0];
			const l = Math.hypot(nx, ny) || 1;
			const o = (i % 2 ? 4 : -4) / l;
			return [from[0] + (to[0] - from[0]) * t + nx * o, from[1] + (to[1] - from[1]) * t + ny * o];
		});
		return line(pts, { w: 0.6, seed, over: 0.2 });
	};
	return {
		metal: shape(base) + shape(plinth) + shape(lower) + shape(upper) + shape(elbow) + shape(hinge) + shape(shade),
		mouth: shape(mouth),
		bulb: shape(bulb),
		glow: wash(mouth, 9101, 4, 4),
		tone:
			hatch(shade, 0.4, 2.2, 9110, { cluster: 4, skip: 0.1 }) +
			hatch(shade, -0.9, 3, 9111, { cluster: 3, skip: 0.3 }) +
			hatch(plinth, 0.1, 2, 9112, { cluster: 5 }) +
			hatch(lower, 1.3, 2.4, 9113, { cluster: 3 }) +
			hatch(upper, 0.3, 2.4, 9114, { cluster: 3 }) +
			hatch(ellipse(150, 366, 90, 12, 24), 0.05, 1.8, 9115, { cluster: 5, skip: 0.1 }),
		ink:
			outline(base, { w: 1.8, heavy: 1.2, seed: 9120 }) +
			line([[70, 352], [70, 364], [210, 364], [210, 352]], { w: 1.6, heavy: 1, seed: 9121, over: 0.4 }) +
			outline(lower, { w: 1.5, heavy: 1, seed: 9122 }) +
			outline(upper, { w: 1.5, heavy: 1, seed: 9123 }) +
			outline(elbow, { w: 1.3, seed: 9124 }) +
			outline(hinge, { w: 1.3, seed: 9125 }) +
			outline(shade, { w: 2, heavy: 1.4, seed: 9126 }) +
			outline(mouth, { w: 1.6, heavy: 1, seed: 9127 }) +
			spring([140, 330], [110, 230], 9128) +
			spring([120, 180], [220, 138], 9129) +
			stroke([[150, 346], [150, 338]], { w: 2, seed: 9130, over: 0.2 }),
		baseSide: shape(baseSide),
	};
}

function packetArt() {
	const { cx, cy, l, w, turn, side } = PACK;
	const c: P = [cx, cy];
	const rect = (x0: number, y0: number, x1: number, y1: number): P[] => spin([[cx + x0, cy + y0], [cx + x1, cy + y0], [cx + x1, cy + y1], [cx + x0, cy + y1]], c, turn);
	const top = rect(-l / 2, -w / 2, l / 2 - 26, w / 2);
	const near = spin([[cx - l / 2, cy + w / 2], [cx + l / 2 - 26, cy + w / 2], [cx + l / 2 - 24, cy + w / 2 + side], [cx - l / 2 + 2, cy + w / 2 + side]], c, turn);
	const rnd = seeded(9201);
	// The right end is torn open: a ragged edge, the flap peeled back, and the dark inside of the box.
	const tear: P[] = Array.from({ length: 9 }, (_, i) => [cx + l / 2 - 26 + (i % 2 ? 7 : -2) + rnd() * 6, cy - w / 2 + (i * w) / 8]);
	const torn = spin(tear, c, turn);
	const inside = spin([[cx + l / 2 - 26, cy - w / 2 + 6], [cx + l / 2 - 2, cy - w / 2 + 12], [cx + l / 2 - 2, cy + w / 2 + side - 4], [cx + l / 2 - 26, cy + w / 2 + side]], c, turn);
	const flap = spin([[cx + l / 2 - 24, cy - w / 2], [cx + l / 2 + 20, cy - w / 2 - 34], [cx + l / 2 + 44, cy - w / 2 - 20], [cx + l / 2 + 30, cy - w / 2 - 6], [cx + l / 2 + 8, cy + w / 2 - 20], [cx + l / 2 - 2, cy + w / 2 - 8]], c, turn);
	const bandL = rect(-l / 2, -w / 2, -l / 2 + 46, w / 2);
	const bandR = rect(l / 2 - 64, -w / 2, l / 2 - 30, w / 2);
	const word = letters('ONE WISH', { x: cx - 4, y: cy + 12, size: 30, seed: 9210, weight: 0.27, track: 0.24, turn });
	const stars = [spin([[cx - l / 2 + 23, cy]], c, turn)[0] as P, spin([[cx + l / 2 - 47, cy]], c, turn)[0] as P].map((p) => sparkle(p[0], p[1], 13, turn));
	const scraps = [
		[[520, 452], [534, 448], [538, 458], [526, 462]],
		[[548, 404], [558, 400], [562, 409]],
	] as P[][];
	const shadow: P[] = spin([[cx - l / 2 + 8, cy + w / 2 + side], [cx + l / 2 - 10, cy + w / 2 + side], [cx + l / 2 + 4, cy + w / 2 + side + 16], [cx - l / 2 + 18, cy + w / 2 + side + 16]], c, turn);
	return {
		card: shape(top) + shape(flap) + scraps.map((s) => shape(s)).join(''),
		near: shape(near),
		nearTone: hatch(near, turn, 2, 9220, { cluster: 5, skip: 0.1 }),
		red: shape(bandL) + shape(bandR),
		inside: hatch(inside, 0.9, 1.6, 9221, { cluster: 5 }) + hatch(inside, -0.5, 2, 9222, { cluster: 4 }),
		flapTone: hatch(flap, 1.6, 3, 9223, { cluster: 3, skip: 0.3 }),
		shadow: hatch(shadow, 0.1, 1.8, 9224, { cluster: 5, skip: 0.1 }) + hatch(shadow, -0.8, 2.4, 9225, { cluster: 4, skip: 0.2 }),
		word,
		stars: stars.map((s) => shape(s)).join(''),
		dots: merge([halftone(top, 6, ([x]) => (x - (cx - l / 2)) / l, 9230)]),
		ink:
			outline(top, { w: 1.8, heavy: 1.3, seed: 9240 }) +
			outline(near, { w: 1.4, heavy: 1, seed: 9241 }) +
			line(torn, { w: 1.3, seed: 9242, over: 0.3 }) +
			outline(flap, { w: 1.4, heavy: 0.8, seed: 9243 }) +
			outline(inside, { w: 1, seed: 9244 }) +
			scraps.map((s, i) => outline(s, { w: 0.9, seed: 9245 + i })).join('') +
			stars.map((s, i) => outline(s, { w: 0.7, seed: 9248 + i })).join(''),
		wear: fibres(cx - l / 2, cy - w, cx + l / 2, cy + w, 120, 9250),
	};
}

function stickArt() {
	const run = curve([TOP, [601, 190], [597, 248], [603, 300], [604, 352]], 10);
	const radius = (t: number) => 6.5 + t * 3 + Math.sin(t * 23) * 0.6 + (Math.abs(t - 0.42) < 0.03 ? 1.6 : 0);
	const stick = willow({ run, radius, seed: 9300, knots: [0.42], light: [540, 240] });
	const bud = curve([[599, 214], [588, 204], [584, 198]], 4);
	const tip = ellipse(TOP[0], TOP[1], 5.5, 2.2, 10);
	return {
		...stick,
		bud: stroke(bud, { w: 3.4, seed: 9310, over: 0.2 }) + line(bud, { w: 0.8, seed: 9311, over: 0.2 }),
		tip: shape(tip),
		tipInk: outline(tip, { w: 0.9, seed: 9312 }),
		pivot: `${at(GRIP[0])}px ${at(GRIP[1])}px`,
	};
}

/** The stick's two halves dropped on the desk between the packet and the hand, splintered where they broke. */
function halvesArt() {
	const a = curve([[412, 512], [452, 504], [494, 506]], 8);
	const b = curve([[486, 488], [520, 498], [552, 494], [572, 500]], 8);
	const ra = (t: number) => 5.5 + t * 1;
	const rb = (t: number) => 7 + t * 1.5;
	const left = willow({ run: a, radius: ra, seed: 9400, knots: [], light: [440, 440] });
	const right = willow({ run: b, radius: rb, seed: 9450, knots: [0.5], light: [520, 440] });
	const aj = splinters(a.at(-1) as P, 1, ra(1), 9490);
	const bj = splinters(b[0] as P, -1, rb(0), 9495);
	const end = (tip: P, r: number, jag: P[]) => [[tip[0], tip[1] - r], ...jag, [tip[0], tip[1] + r]] as P[];
	const ends = [end(a.at(-1) as P, ra(1), aj.jag), end(b[0] as P, rb(0), bj.jag)];
	const shadow = [tube(a.map(([x, y]): P => [x + 3, y + 8]), () => 5.5), tube(b.map(([x, y]): P => [x + 3, y + 8]), () => 7)];
	return {
		fill: left.fill + right.fill,
		grain: left.grain + right.grain + left.knots + right.knots + left.flecks + right.flecks,
		tone: left.tone + right.tone,
		ink: left.ink + right.ink + ends.map((e, i) => line(e, { w: 1.2, seed: 9480 + i, over: 0.2 })).join('') + aj.fibre + bj.fibre,
		ends: ends.map((e) => shape(e)).join(''),
		shadow: shadow.map((s, i) => hatch(s, 0.3, 1.6, 9470 + i, { cluster: 5, skip: 0.1 })).join(''),
		origin: `${at(492)}px ${at(502)}px`,
	};
}

/** A finger: a tube along a run with a rounded tip and a rounded base. */
function capsule(run: P[], r: (t: number) => number): P[] {
	const side = tube(run, r);
	const n = run.length;
	const cap = (at0: P, toward: P, radius: number, from: P): P[] => {
		const a0 = Math.atan2(from[1] - at0[1], from[0] - at0[0]);
		const dir = Math.atan2(at0[1] - toward[1], at0[0] - toward[0]);
		const sweep = ((dir - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
		return Array.from({ length: 9 }, (_, i) => {
			const a = a0 + (sweep * 2 * (i + 1)) / 10;
			return [at0[0] + Math.cos(a) * radius, at0[1] + Math.sin(a) * radius];
		});
	};
	const tip = run[n - 1] as P;
	const base = run[0] as P;
	const left = side.slice(0, n);
	const right = side.slice(n);
	return [...left, ...cap(tip, run[n - 2] as P, r(1), left[n - 1] as P), ...right, ...cap(base, run[1] as P, r(0), right[n - 1] as P)];
}

/** A right hand seen from the back: thumb and index finger pinch the stick, the other three fingers curled into the palm, a knitted sleeve to the edge. */
function handArt() {
	const [gx, gy] = GRIP;
	const back: P[] = curve([[578, 612], [566, 530], [568, 466], [584, 424], [612, 402], [650, 396], [688, 404], [708, 430], [710, 482], [698, 540], [690, 612]], 5);
	const thumb = capsule(curve([[596, 476], [586, 426], [588, 378], [gx - 7, gy + 12]], 6), (t) => 14.5 - t * 4.5);
	const index = capsule(curve([[630, 420], [632, 380], [626, 350], [gx + 9, gy + 6]], 6), (t) => 12 - t * 2.5);
	const curled = [0, 1, 2].map((k) => capsule(curve([[650 + k * 19, 432 + k * 6], [652 + k * 19, 408 + k * 6], [654 + k * 18, 396 + k * 7]], 4), () => 11 - k * 1.3));
	const sleeve: P[] = [[556, 548], [712, 540], [728, H + 12], [540, H + 12]];
	const nail = spin(ellipse(gx - 7, gy + 16, 5.2, 7.5, 12), [gx - 7, gy + 16], 0.12);
	const creases = [curve([[618, 368], [627, 364], [636, 368]], 3), curve([[613, 346], [619, 343], [627, 346]], 3), curve([[576, 410], [585, 405], [596, 410]], 3)];
	const knuckles = [0, 1, 2, 3].map((k) => curve([[624 + k * 20, 412 + k * 4], [630 + k * 20, 408 + k * 4], [636 + k * 20, 412 + k * 4]], 3));
	const tendons = [curve([[630, 424], [632, 470], [634, 520]], 4), curve([[652, 432], [652, 476], [652, 524]], 4), curve([[674, 438], [670, 480], [668, 526]], 4)];
	const ribs = Array.from({ length: 9 }, (_, k) => [[562 + k * 18, 548 - k * 0.6], [556 + k * 21, H + 10]] as P[]);
	const shadeSide: P[] = [[692, 410], [710, 450], [704, 530], [690, 560], [668, 540], [680, 470]];
	return {
		fingers: curled.map((c) => shape(c)).join('') + shape(index),
		fingerTone: curled.map((c, k) => hatch(c, 1.3, 2.6, 9511 + k, { cluster: 3, skip: 0.3 })).join('') + hatch(index, 1.25, 3, 9514, { cluster: 3, skip: 0.4, trim: 0.35 }),
		fingerInk: curled.map((c, k) => outline(c, { w: 1.3, heavy: 1, seed: 9523 + k })).join('') + outline(index, { w: 1.6, heavy: 1.2, seed: 9522 }) + creases.slice(0, 2).map((n, k) => line(n, { w: 0.8, seed: 9529 + k, over: 0.2 })).join(''),
		skin: shape(back),
		thumb: shape(thumb),
		thumbTone: hatch(thumb, 2.5, 3, 9515, { cluster: 3, skip: 0.45, trim: 0.45 }),
		thumbInk: outline(thumb, { w: 1.6, heavy: 1.2, seed: 9521 }) + outline(nail, { w: 0.9, seed: 9527 }) + line(creases[2] as P[], { w: 0.8, seed: 9528, over: 0.2 }),
		sleeve: shape(sleeve),
		tone: hatch(shadeSide, 1.9, 2.4, 9510, { cluster: 3, skip: 0.2, trim: 0.3 }),
		sleeveTone: hatch(sleeve, 1.4, 2.6, 9516, { cluster: 4, skip: 0.15 }) + hatch(sleeve, -0.3, 3.6, 9517, { cluster: 3, skip: 0.4 }),
		ink:
			outline(back, { w: 1.8, heavy: 1.4, seed: 9520 }) +
			knuckles.map((n, k) => line(n, { w: 0.8, seed: 9545 + k, over: 0.2 })).join('') +
			tendons.map((n, k) => line(n, { w: 0.5, seed: 9533 + k, over: 0.2 })).join(''),
		sleeveInk: outline(sleeve, { w: 1.8, heavy: 1.2, seed: 9531 }) + ribs.map((r, k) => stroke(r, { w: 0.8, seed: 9540 + k, over: 0 })).join(''),
	};
}

function phoneArt() {
	const { cx, cy, w, h, turn } = PHONE;
	const c: P = [cx, cy];
	const body = spin(box(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 16, 4), c, turn);
	const edge = spin(box(cx - w / 2 + 3, cy - h / 2 + 8, cx + w / 2 + 3, cy + h / 2 + 8, 16, 4), c, turn);
	const screen = spin(box(cx - w / 2 + 9, cy - h / 2 + 12, cx + w / 2 - 9, cy + h / 2 - 12, 9, 3), c, turn);
	const bubble = spin(box(cx - 44, cy - 34, cx + 40, cy + 14, 12, 3), c, turn);
	const tail = spin([[cx - 34, cy + 12], [cx - 44, cy + 26], [cx - 22, cy + 13]], c, turn);
	const word = letters('YES!', { x: cx - 6, y: cy + 1, size: 26, seed: 9610, weight: 0.27, track: 0.22, turn });
	const love = spin(heart(cx + 26, cy + 40, 9), c, turn);
	const glint: P[] = spin([[cx - 30, cy - 70], [cx + 4, cy - 70], [cx - 40, cy + 60], [cx - 52, cy + 60]], c, turn);
	const lines = [0, 1].map((k) => spin([[cx - 36, cy - 58 + k * 10], [cx + (k ? 0 : 20), cy - 58 + k * 10]], c, turn));
	const shadow = spin(box(cx - w / 2 + 6, cy - h / 2 + 18, cx + w / 2 + 12, cy + h / 2 + 18, 16, 4), c, turn);
	const rays = Array.from({ length: 8 }, (_, k) => {
		const a = (k / 8) * Math.PI * 2 + 0.2;
		const r0 = 108;
		return stroke([[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.75], [cx + Math.cos(a) * (r0 + 14), cy + Math.sin(a) * (r0 + 14) * 0.75]], { w: 1.4, seed: 9640 + k, over: 0.3 });
	}).join('');
	return {
		body: shape(body),
		edge: shape(edge),
		edgeTone: hatch(edge, 0.3, 1.8, 9620, { cluster: 5 }),
		shadow: hatch(shadow, 0.6, 2, 9621, { cluster: 5, skip: 0.1 }),
		glass: shape(screen),
		dark: hatch(screen, 0.75, 1.5, 9622, { cluster: 6, skip: 0.04, trim: 0.05 }) + hatch(screen, -0.7, 1.9, 9623, { cluster: 5, skip: 0.08, trim: 0.05 }),
		glint: shape(glint),
		ink: outline(body, { w: 2, heavy: 1.5, seed: 9630 }) + outline(screen, { w: 1.1, seed: 9631 }) + stroke(spin([[cx - 14, cy - h / 2 + 6], [cx + 14, cy - h / 2 + 6]], c, turn), { w: 2.4, seed: 9632, over: 0.2 }),
		bubble: shape(bubble) + shape(tail),
		bubbleInk: outline(bubble, { w: 1.2, seed: 9633 }) + line(tail, { w: 1.1, seed: 9634, over: 0.2 }),
		word,
		love: shape(love),
		loveInk: outline(love, { w: 0.9, seed: 9635 }),
		lines: lines.map((l, k) => stroke(l, { w: 2.4, seed: 9636 + k, over: 0.2 })).join(''),
		light: wash(ellipse(cx, cy, 120, 98, 32), 9637, 8, 12),
		rays,
		origin: `${at(cx)}px ${at(cy)}px`,
	};
}

/** Ink flicks round the break as it goes, and a few chips of bark. */
function burstArt() {
	const at0: P = [GRIP[0] - 2, GRIP[1] - 26];
	const rnd = seeded(9700);
	const rays = Array.from({ length: 9 }, (_, i) => {
		const a = (i / 9) * Math.PI * 2 + 0.3;
		return stroke([[at0[0] + Math.cos(a) * 18, at0[1] + Math.sin(a) * 16], [at0[0] + Math.cos(a) * (34 + rnd() * 10), at0[1] + Math.sin(a) * (30 + rnd() * 8)]], { w: 1.8, seed: 9701 + i, over: 0.3 });
	}).join('');
	const chips = Array.from({ length: 4 }, (_, i) => {
		const p: P = [at0[0] + (rnd() - 0.5) * 70, at0[1] - 10 - rnd() * 34];
		return outline([p, [p[0] + 5, p[1] - 1], [p[0] + 4, p[1] + 2]], { w: 0.9, seed: 9720 + i });
	}).join('');
	return rays + chips + asterisk(at0[0] + 40, at0[1] - 30, 6, 9730);
}

/** A box in the scene as CSS percentages, for the button laid over it. */
const spot = (x0: number, y0: number, x1: number, y1: number) => `left:${(x0 / W) * 100}%;top:${(y0 / H) * 100}%;width:${((x1 - x0) / W) * 100}%;height:${((y1 - y0) / H) * 100}%`;

/** The whole figure, frozen into wish-desk.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		room: roomArt(),
		lamp: lampArt(),
		packet: packetArt(),
		stick: stickArt(),
		halves: halvesArt(),
		hand: handArt(),
		phone: phoneArt(),
		burst: burstArt(),
		stickSpot: spot(400, 130, 720, 530),
	};
}
